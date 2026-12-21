import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { supabase } from './supabase';

function sanitizeFileName(name) {
  return (name || 'formulario')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
}

function formatAnswerDisplay(item, rawAnswer) {
  if (item.type === 'checkbox_comment') {
    const checked = rawAnswer?.checked ? 'Sí (Verificado)' : 'Pendiente / No';
    const comment = rawAnswer?.comment?.trim() || '';
    return { status: checked, comment };
  }

  if (item.type === 'rating') {
    return {
      status: rawAnswer ? `${rawAnswer} / 5 estrellas` : 'Sin calificar',
      comment: '',
    };
  }

  if (typeof rawAnswer === 'object' && rawAnswer !== null) {
    return {
      status: rawAnswer.value || (rawAnswer.checked ? 'Sí' : 'No'),
      comment: rawAnswer.comment || '',
    };
  }

  return {
    status: rawAnswer !== undefined && rawAnswer !== '' ? String(rawAnswer) : 'Sin respuesta',
    comment: '',
  };
}

function buildFileBase(submission) {
  const titleSlug = sanitizeFileName(submission.form_title);
  const roomPart = submission.room_number ? `_hab_${sanitizeFileName(submission.room_number)}` : '';
  const datePart = submission.inspection_date
    ? `_${sanitizeFileName(submission.inspection_date)}`
    : `_${new Date(submission.submitted_at).toISOString().slice(0, 10)}`;
  return `${titleSlug}${roomPart}${datePart}`;
}

function renderImageToJpeg(img) {
  const maxWidth = 1400;
  let width = img.naturalWidth || img.width || 1200;
  let height = img.naturalHeight || img.height || 900;

  if (width > maxWidth) {
    height = Math.round((height * maxWidth) / width);
    width = maxWidth;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.88),
    width,
    height,
  };
}

function blobToCanvasJpeg(blob) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const result = renderImageToJpeg(img);
        resolve(result);
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo decodificar la imagen desde el blob'));
    };
    img.src = objectUrl;
  });
}

function dataUrlToCanvasJpeg(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        resolve(renderImageToJpeg(img));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('No se pudo decodificar el dataURL'));
    img.src = dataUrl;
  });
}

async function loadPhotoForPdf(url) {
  if (!url) return null;

  // Caso 1: ya es un dataURL local (base64)
  if (url.startsWith('data:image/')) {
    try {
      return await dataUrlToCanvasJpeg(url);
    } catch {
      return { dataUrl: url, width: 1200, height: 900 };
    }
  }

  // Caso 2: descarga directa desde Supabase Storage (evita bloqueos CORS)
  const storageMarker = '/storage/v1/object/public/form-photos/';
  if (supabase && url.includes(storageMarker)) {
    try {
      const rawPath = url.split(storageMarker)[1].split('?')[0];
      const filePath = decodeURIComponent(rawPath);
      const { data: blob, error } = await supabase.storage
        .from('form-photos')
        .download(filePath);

      if (!error && blob) {
        return await blobToCanvasJpeg(blob);
      }
    } catch (err) {
      console.warn('Descarga vía Supabase Storage falló, intentando fetch:', err);
    }
  }

  // Caso 3: respaldo vía fetch sin caché
  try {
    const cacheBuster = url.includes('?') ? `${url}&t=${Date.now()}` : `${url}?t=${Date.now()}`;
    const response = await fetch(cacheBuster, { mode: 'cors', cache: 'no-store' });
    if (response.ok) {
      const blob = await response.blob();
      return await blobToCanvasJpeg(blob);
    }
  } catch (err) {
    console.error('No se pudo cargar la foto para el PDF:', url, err);
  }

  return null;
}

export async function exportToPDF(submission) {
  const form = submission.form_snapshot;
  const photosMap = submission.answers?.__photos || {};
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Encabezado superior
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 88, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(form.title || 'Formulario', 40, 38);

  if (form.subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(253, 186, 116);
    doc.text(form.subtitle, 40, 56);
  }

  if (form.description) {
    doc.setFontSize(8.5);
    doc.setTextColor(203, 213, 225);
    doc.text(form.description, 40, 72);
  }

  // Datos de cabecera
  let currentY = 106;
  const headerRows = (form.header_fields || []).map((field) => [
    field.label,
    submission.header_values?.[field.id] || '—',
  ]);

  if (headerRows.length > 0) {
    autoTable(doc, {
      startY: currentY,
      body: headerRows,
      theme: 'grid',
      styles: { fontSize: 9.5, cellPadding: 6, textColor: [30, 41, 59] },
      columnStyles: {
        0: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 160 },
        1: { fillColor: [255, 255, 255] },
      },
      margin: { left: 40, right: 40 },
    });
    currentY = doc.lastAutoTable.finalY + 14;
  }

  // Secciones e ítems
  const tableBody = [];
  const questionsWithPhotos = [];

  (form.sections || []).forEach((section) => {
    tableBody.push([
      {
        content: section.title.toUpperCase(),
        colSpan: 3,
        styles: {
          fillColor: [255, 237, 213],
          textColor: [217, 83, 30],
          fontStyle: 'bold',
          fontSize: 9.5,
        },
      },
    ]);

    (section.items || []).forEach((item) => {
      const formatted = formatAnswerDisplay(item, submission.answers?.[item.id]);
      const itemPhotos = photosMap[item.id] || [];
      if (itemPhotos.length > 0) {
        questionsWithPhotos.push({
          sectionTitle: section.title,
          itemLabel: item.label,
          photos: itemPhotos,
        });
      }
      const photoTag =
        itemPhotos.length > 0 ? `\n[Ver ${itemPhotos.length} foto(s) en Evidencia Fotográfica]` : '';
      tableBody.push([
        item.label,
        formatted.status,
        `${formatted.comment || '—'}${photoTag}`.trim(),
      ]);
    });
  });

  autoTable(doc, {
    startY: currentY,
    head: [['Elemento / Pregunta', 'Estado / Respuesta', 'Comentarios']],
    body: tableBody,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9.5,
    },
    styles: {
      fontSize: 8.8,
      cellPadding: 6,
      overflow: 'linebreak',
      valign: 'middle',
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 210 },
      1: { cellWidth: 110, halign: 'center' },
      2: { cellWidth: 'auto' },
    },
    margin: { left: 40, right: 40 },
  });

  currentY = doc.lastAutoTable.finalY + 14;

  // Notas generales
  if (form.include_general_notes) {
    autoTable(doc, {
      startY: currentY,
      head: [[form.general_notes_label || 'Notas generales']],
      body: [[submission.general_notes?.trim() || 'Sin novedades registradas.']],
      theme: 'grid',
      headStyles: { fillColor: [255, 237, 213], textColor: [217, 83, 30], fontStyle: 'bold' },
      styles: { fontSize: 9, cellPadding: 8, textColor: [30, 41, 59] },
      margin: { left: 40, right: 40 },
    });
    currentY = doc.lastAutoTable.finalY + 16;
  }

  // Leyendas y copyright
  if ((form.footer_notes && form.footer_notes.length > 0) || form.copyright) {
    if (currentY > pageHeight - 90) {
      doc.addPage();
      currentY = 48;
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);

    (form.footer_notes || []).forEach((note) => {
      doc.text(note, 40, currentY);
      currentY += 12;
    });

    if (form.copyright) {
      currentY += 4;
      doc.setFont('helvetica', 'bold');
      doc.text(form.copyright, 40, currentY);
    }
  }

  // ================= EVIDENCIA FOTOGRÁFICA EN TAMAÑO GRANDE =================
  if (questionsWithPhotos.length > 0) {
    doc.addPage();
    let y = 48;
    const marginX = 40;
    const usableWidth = pageWidth - marginX * 2;

    doc.setFillColor(15, 23, 42);
    doc.roundedRect(marginX, y - 16, usableWidth, 34, 6, 6, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('EVIDENCIA FOTOGRÁFICA POR PREGUNTA', marginX + 14, y + 6);
    y += 38;

    for (const group of questionsWithPhotos) {
      if (y > pageHeight - 280) {
        doc.addPage();
        y = 48;
      }

      doc.setFillColor(255, 237, 213);
      doc.roundedRect(marginX, y, usableWidth, 26, 4, 4, 'F');
      doc.setTextColor(217, 83, 30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      const headerText = `${group.sectionTitle.toUpperCase()}  —  ${group.itemLabel} (${group.photos.length})`;
      doc.text(doc.splitTextToSize(headerText, usableWidth - 16)[0], marginX + 10, y + 17);
      y += 36;

      for (const photo of group.photos) {
        const loaded = await loadPhotoForPdf(photo.url);
        if (!loaded?.dataUrl) continue;

        const origW = loaded.width || photo.width || 1200;
        const origH = loaded.height || photo.height || 900;
        const maxImgW = usableWidth;
        const maxImgH = 320;
        const ratio = Math.min(maxImgW / origW, maxImgH / origH);
        const drawW = origW * ratio;
        const drawH = origH * ratio;

        if (y + drawH + 20 > pageHeight - 36) {
          doc.addPage();
          y = 48;
        }

        const drawX = marginX + (usableWidth - drawW) / 2;
        try {
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(1);
          doc.rect(drawX - 2, y - 2, drawW + 4, drawH + 4);
          doc.addImage(loaded.dataUrl, 'JPEG', drawX, y, drawW, drawH);
          y += drawH + 18;
        } catch (err) {
          console.error('Error agregando imagen al PDF:', err);
        }
      }

      y += 8;
    }
  }

  doc.save(`${buildFileBase(submission)}.pdf`);
}

export function exportToExcel(submission) {
  const form = submission.form_snapshot;
  const photosMap = submission.answers?.__photos || {};
  const rows = [
    ['FORMULARIO', form.title],
    ['SUBTÍTULO', form.subtitle || ''],
    ['FECHA DE REGISTRO', new Date(submission.submitted_at).toLocaleString('es-CO')],
    [],
  ];

  (form.header_fields || []).forEach((field) => {
    rows.push([field.label, submission.header_values?.[field.id] || '']);
  });

  rows.push([]);
  rows.push(['Sección', 'Elemento / Pregunta', 'Estado / Respuesta', 'Comentarios', 'Fotos']);

  (form.sections || []).forEach((section) => {
    (section.items || []).forEach((item) => {
      const formatted = formatAnswerDisplay(item, submission.answers?.[item.id]);
      const photoUrls = (photosMap[item.id] || []).map((p) => p.url).join(' | ');
      rows.push([section.title, item.label, formatted.status, formatted.comment, photoUrls]);
    });
  });

  if (form.include_general_notes) {
    rows.push([]);
    rows.push([form.general_notes_label || 'Notas generales', submission.general_notes || '']);
  }

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [{ wch: 24 }, { wch: 48 }, { wch: 22 }, { wch: 45 }, { wch: 40 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Respuesta');
  XLSX.writeFile(workbook, `${buildFileBase(submission)}.xlsx`);
}

export function exportToWord(submission) {
  const form = submission.form_snapshot;
  const photosMap = submission.answers?.__photos || {};

  const headerHtml = (form.header_fields || [])
    .map(
      (f) =>
        `<tr><td style="background:#f1f5f9;font-weight:bold;padding:8px;border:1px solid #cbd5e1;width:32%;">${f.label}</td><td style="padding:8px;border:1px solid #cbd5e1;">${submission.header_values?.[f.id] || '—'}</td></tr>`
    )
    .join('');

  const sectionsHtml = (form.sections || [])
    .map((section) => {
      const itemsHtml = (section.items || [])
        .map((item) => {
          const formatted = formatAnswerDisplay(item, submission.answers?.[item.id]);
          const itemPhotos = photosMap[item.id] || [];
          const photosHtml = itemPhotos.length
            ? `<div style="margin-top:8px;">${itemPhotos
                .map(
                  (p) =>
                    `<img src="${p.url}" style="max-width:420px;width:100%;height:auto;margin-top:6px;border:1px solid #cbd5e1;display:block;" />`
                )
                .join('')}</div>`
            : '';

          return `<tr>
            <td style="padding:7px;border:1px solid #cbd5e1;">${item.label}</td>
            <td style="padding:7px;border:1px solid #cbd5e1;text-align:center;">${formatted.status}</td>
            <td style="padding:7px;border:1px solid #cbd5e1;">${formatted.comment || '—'}${photosHtml}</td>
          </tr>`;
        })
        .join('');

      return `<tr><td colspan="3" style="background:#ffedd5;color:#d9531e;font-weight:bold;padding:8px;border:1px solid #cbd5e1;">${section.title.toUpperCase()}</td></tr>${itemsHtml}`;
    })
    .join('');

  const footerHtml = (form.footer_notes || [])
    .map((n) => `<p style="margin:2px 0;font-size:11px;color:#64748b;">${n}</p>`)
    .join('');

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8"><title>${form.title}</title></head>
      <body style="font-family:Calibri,Arial,sans-serif;color:#0f172a;">
        <h1 style="margin-bottom:4px;color:#0f172a;">${form.title}</h1>
        <p style="margin-top:0;color:#d9531e;font-weight:bold;">${form.subtitle || ''}</p>
        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">${headerHtml}</table>
        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
          <thead>
            <tr style="background:#1e293b;color:#ffffff;">
              <th style="padding:8px;border:1px solid #1e293b;text-align:left;">Elemento / Pregunta</th>
              <th style="padding:8px;border:1px solid #1e293b;text-align:center;">Estado / Respuesta</th>
              <th style="padding:8px;border:1px solid #1e293b;text-align:left;">Comentarios y Evidencia</th>
            </tr>
          </thead>
          <tbody>${sectionsHtml}</tbody>
        </table>
        ${
          form.include_general_notes
            ? `<div style="border:1px solid #cbd5e1;padding:10px;margin-bottom:16px;">
                <strong style="color:#d9531e;">${form.general_notes_label || 'Notas'}:</strong>
                <p style="margin-top:6px;">${submission.general_notes || 'Sin novedades.'}</p>
              </div>`
            : ''
        }
        ${footerHtml}
        ${form.copyright ? `<p style="font-size:11px;font-weight:bold;color:#475569;margin-top:8px;">${form.copyright}</p>` : ''}
      </body>
    </html>
  `;

  const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
  triggerDownload(blob, `${buildFileBase(submission)}.doc`);
}

export function exportToCSV(submission) {
  const form = submission.form_snapshot;
  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const lines = [
    ['Sección', 'Elemento / Pregunta', 'Estado / Respuesta', 'Comentarios'].map(escapeCsv).join(','),
  ];

  (form.sections || []).forEach((section) => {
    (section.items || []).forEach((item) => {
      const formatted = formatAnswerDisplay(item, submission.answers?.[item.id]);
      lines.push(
        [section.title, item.label, formatted.status, formatted.comment].map(escapeCsv).join(',')
      );
    });
  });

  const blob = new Blob(['\ufeff', lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${buildFileBase(submission)}.csv`);
}

export function exportToJSON(submission) {
  const blob = new Blob([JSON.stringify(submission, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  triggerDownload(blob, `${buildFileBase(submission)}.json`);
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
