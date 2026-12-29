import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { supabase } from './supabase';

// Mapeo exacto de los campos internos del PDF oficial IHG (Columna 1 y Columna 2)
const IHG_COL1_TEXT_FIELDS = {
  room_number: 'Text Field 6',
  inspection_date: 'Text Field 5',
  completed_by: 'Text Field 4',
};

const IHG_COL2_TEXT_FIELDS = {
  room_number: 'Text Field 1',
  inspection_date: 'Text Field 2',
  completed_by: 'Text Field 3',
};

const IHG_COL1_CHECKBOX_MAP = {
  'ent-1': 'Check Box 1',
  'ent-2': 'Check Box 2',
  'ent-3': 'Check Box 3',
  'hab-1': 'Check Box 7',
  'hab-2': 'Check Box 9',
  'hab-3': 'Check Box 12',
  'hab-4': 'Check Box 13',
  'hab-5': 'Check Box 14',
  'hab-6': 'Check Box 15',
  'hab-7': 'Check Box 16',
  'hab-8': 'Check Box 17',
  'hab-9': 'Check Box 18',
  'hab-10': 'Check Box 20',
  'hab-11': 'Check Box 21',
  'hab-12': 'Check Box 22',
  'hab-13': 'Check Box 23',
  'ban-1': 'Check Box 45',
  'ban-2': 'Check Box 46',
  'ban-3': 'Check Box 47',
  'ban-4': 'Check Box 48',
  'ban-5': 'Check Box 49',
  'ban-6': 'Check Box 50',
  'ban-7': 'Check Box 51',
  'ban-8': 'Check Box 52',
  'ban-9': 'Check Box 53',
};

const IHG_COL2_CHECKBOX_MAP = {
  'ent-1': 'Check Box 4',
  'ent-2': 'Check Box 5',
  'ent-3': 'Check Box 6',
  'hab-1': 'Check Box 8',
  'hab-2': 'Check Box 10',
  'hab-3': 'Check Box 25',
  'hab-4': 'Check Box 26',
  'hab-5': 'Check Box 27',
  'hab-6': 'Check Box 28',
  'hab-7': 'Check Box 29',
  'hab-8': 'Check Box 31',
  'hab-9': 'Check Box 32',
  'hab-10': 'Check Box 33',
  'hab-11': 'Check Box 54',
  'hab-12': 'Check Box 34',
  'hab-13': 'Check Box 36',
  'ban-1': 'Check Box 35',
  'ban-2': 'Check Box 37',
  'ban-3': 'Check Box 38',
  'ban-4': 'Check Box 39',
  'ban-5': 'Check Box 40',
  'ban-6': 'Check Box 41',
  'ban-7': 'Check Box 42',
  'ban-8': 'Check Box 43',
  'ban-9': 'Check Box 44',
};

function sanitizeFileName(name) {
  return (name || 'formulario')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
}

function sanitizeWinAnsi(text) {
  return String(text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ');
}

function wrapTextLines(text, font, fontSize, maxWidth) {
  const safe = sanitizeWinAnsi(text);
  const paragraphs = safe.split('\n');
  const lines = [];

  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }
    const words = paragraph.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (font.widthOfTextAtSize(testLine, fontSize) <= maxWidth) {
        currentLine = testLine;
      } else {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) lines.push(currentLine);
  }
  return lines;
}

function dataUrlToUint8Array(dataUrl) {
  const base64 = dataUrl.split(',')[1];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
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

  if (url.startsWith('data:image/')) {
    try {
      return await dataUrlToCanvasJpeg(url);
    } catch {
      return { dataUrl: url, width: 1200, height: 900 };
    }
  }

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

// =========================================================================
// EXPORTADOR PDF OFICIAL IHG (100% IDÉNTICO + ANEXO CON ESTILO ORIGINAL IHG)
// =========================================================================
async function exportIHGTemplatePDF(submission) {
  const response = await fetch('/templates/ihg-checklist.pdf', { cache: 'no-store' });
  if (!response.ok) {
    throw new Error('No se encontró la plantilla oficial /templates/ihg-checklist.pdf');
  }

  const templateBytes = await response.arrayBuffer();
  const pdfDoc = await PDFDocument.load(templateBytes);
  const pdfForm = pdfDoc.getForm();
  const firstPage = pdfDoc.getPages()[0];
  const form = submission.form_snapshot;

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  // Paleta exacta extraída del PDF original IHG
  const IHG_ORANGE = rgb(0.909, 0.285, 0.061);
  const IHG_BLACK = rgb(0, 0, 0);
  const IHG_TEXT = rgb(0.15, 0.15, 0.15);
  const IHG_MUTED = rgb(0.42, 0.42, 0.42);
  const IHG_LINE = rgb(0.82, 0.82, 0.82);

  const setSafeText = (fieldName, value) => {
    try {
      const field = pdfForm.getTextField(fieldName);
      field.setText(sanitizeWinAnsi(value));
    } catch (err) {
      console.warn(`No se pudo rellenar ${fieldName}:`, err);
    }
  };

  const room2Data = submission.answers?.__room2;
  const hasRoom2 = Boolean(room2Data?.enabled);

  // Priorizar header_values.room_number para que Columna 1 muestre SOLO la habitación 1 (sin "/")
  const room1Only =
    submission.header_values?.room_number ||
    String(submission.room_number || '').split('/')[0].trim() ||
    '';

  const inspections = [
    {
      index: 1,
      title: 'Habitación 1',
      room: room1Only,
      date: submission.header_values?.inspection_date || submission.inspection_date || '',
      completedBy: submission.header_values?.completed_by || submission.completed_by || '',
      answers: submission.answers || {},
      photosMap: submission.answers?.__photos || {},
      generalNotes: submission.general_notes || '',
      textFieldMap: IHG_COL1_TEXT_FIELDS,
      checkboxMap: IHG_COL1_CHECKBOX_MAP,
      maxInlineWidth: 138,
    },
  ];

  if (hasRoom2) {
    inspections.push({
      index: 2,
      title: 'Habitación 2',
      room: room2Data.header_values?.room_number || '',
      date: room2Data.header_values?.inspection_date || '',
      completedBy: room2Data.header_values?.completed_by || '',
      answers: room2Data.answers || {},
      photosMap: room2Data.answers?.__photos || {},
      generalNotes: room2Data.general_notes || '',
      textFieldMap: IHG_COL2_TEXT_FIELDS,
      checkboxMap: IHG_COL2_CHECKBOX_MAP,
      maxInlineWidth: 132,
    });
  }

  const inlineNotesToDraw = [];
  const annexBlocks = [];

  for (const insp of inspections) {
    setSafeText(insp.textFieldMap.room_number, insp.room);
    setSafeText(insp.textFieldMap.inspection_date, insp.date);
    setSafeText(insp.textFieldMap.completed_by, insp.completedBy);

    const annexItems = [];

    (form.sections || []).forEach((section) => {
      (section.items || []).forEach((item) => {
        const ans = insp.answers?.[item.id];
        const checkboxName = insp.checkboxMap[item.id];
        const itemPhotos = insp.photosMap[item.id] || [];
        const rawComment = (ans?.comment || '').trim();
        const cleanComment = sanitizeWinAnsi(rawComment).replace(/\n+/g, ' ');

        let cbRect = null;
        if (checkboxName) {
          try {
            const cb = pdfForm.getCheckBox(checkboxName);
            const widgets = cb.acroField.getWidgets();
            if (widgets.length > 0) {
              cbRect = widgets[0].getRectangle();
            }
            if (ans?.checked) {
              cb.check();
            } else {
              cb.uncheck();
            }
          } catch (err) {
            console.warn(`No se pudo procesar ${checkboxName}:`, err);
          }
        }

        const inlineFontSize = 6.8;
        const hasPhotos = itemPhotos.length > 0;
        const hasComment = cleanComment.length > 0;
        const commentWidth = hasComment
          ? fontRegular.widthOfTextAtSize(cleanComment, inlineFontSize)
          : 0;
        const commentOverflows = hasComment && commentWidth > insp.maxInlineWidth;

        if (cbRect && (hasComment || hasPhotos)) {
          let labelToDraw = '';
          let isReference = false;

          if (commentOverflows && hasPhotos) {
            labelToDraw = `Ver comentario y ${itemPhotos.length} foto(s) anexas`;
            isReference = true;
          } else if (commentOverflows) {
            labelToDraw = 'Ver comentario anexo';
            isReference = true;
          } else if (hasComment && hasPhotos) {
            const combined = `${cleanComment} (+${itemPhotos.length} foto${itemPhotos.length > 1 ? 's' : ''})`;
            if (fontRegular.widthOfTextAtSize(combined, inlineFontSize) <= insp.maxInlineWidth) {
              labelToDraw = combined;
              isReference = false;
            } else {
              labelToDraw = `Ver comentario y ${itemPhotos.length} foto(s) anexas`;
              isReference = true;
            }
          } else if (hasPhotos) {
            labelToDraw = `Ver ${itemPhotos.length} foto(s) anexas`;
            isReference = true;
          } else if (hasComment) {
            labelToDraw = cleanComment;
            isReference = false;
          }

          if (labelToDraw) {
            inlineNotesToDraw.push({
              x: cbRect.x + cbRect.width + 5,
              y: cbRect.y + 2,
              text: labelToDraw,
              isReference,
              fontSize: inlineFontSize,
            });
          }
        }

        if (commentOverflows || hasPhotos) {
          annexItems.push({
            sectionTitle: section.title,
            itemLabel: item.label,
            checked: Boolean(ans?.checked),
            comment: rawComment,
            photos: itemPhotos,
          });
        }
      });
    });

    const hasGeneralNotes = Boolean(insp.generalNotes && insp.generalNotes.trim());
    if (hasGeneralNotes || annexItems.length > 0) {
      annexBlocks.push({
        title: insp.title,
        room: insp.room,
        date: insp.date,
        completedBy: insp.completedBy,
        generalNotes: insp.generalNotes.trim(),
        items: annexItems,
      });
    }
  }

  pdfForm.flatten();

  for (const note of inlineNotesToDraw) {
    firstPage.drawText(note.text, {
      x: note.x,
      y: note.y,
      size: note.fontSize,
      font: note.isReference ? fontItalic : fontRegular,
      color: note.isReference ? IHG_ORANGE : IHG_TEXT,
    });
  }

  // ================= ANEXO COMPACTO CON ESTILO ORIGINAL IHG =================
  if (annexBlocks.length > 0) {
    const PAGE_W = 595.28;
    const PAGE_H = 841.89;
    const MARGIN_X = 48;
    const USABLE_W = PAGE_W - MARGIN_X * 2;
    const FOOTER_Y = 30;

    const drawFooter = (targetPage) => {
      if (!form.copyright) return;
      targetPage.drawText(sanitizeWinAnsi(form.copyright), {
        x: MARGIN_X,
        y: FOOTER_Y,
        size: 6,
        font: fontRegular,
        color: IHG_BLACK,
      });
    };

    const drawCentered = (targetPage, text, yPos, size, font, color) => {
      const safe = sanitizeWinAnsi(text);
      const w = font.widthOfTextAtSize(safe, size);
      targetPage.drawText(safe, {
        x: (PAGE_W - w) / 2,
        y: yPos,
        size,
        font,
        color,
      });
    };

    let page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    drawFooter(page);
    let y = PAGE_H - 54;

    const ensureSpace = (neededHeight) => {
      if (y - neededHeight < 52) {
        page = pdfDoc.addPage([PAGE_W, PAGE_H]);
        drawFooter(page);
        y = PAGE_H - 50;
      }
    };

    // Encabezado idéntico al estilo del PDF original IHG
    drawCentered(page, 'Anexo de observaciones y evidencia', y, 16, fontBold, IHG_BLACK);
    y -= 17;
    drawCentered(
      page,
      form.subtitle || 'PROGRAMA DE LIMPIEZA 5-S IHG WAY OF CLEAN',
      y,
      9.5,
      fontRegular,
      IHG_ORANGE
    );
    y -= 14;
    page.drawLine({
      start: { x: MARGIN_X, y },
      end: { x: PAGE_W - MARGIN_X, y },
      thickness: 0.8,
      color: IHG_ORANGE,
    });
    y -= 18;

    for (const block of annexBlocks) {
      ensureSpace(46);

      // Línea compacta de datos de la habitación (estilo tabla IHG)
      const roomTitle = sanitizeWinAnsi(`${block.title}`);
      page.drawText(roomTitle, {
        x: MARGIN_X,
        y,
        size: 11,
        font: fontBold,
        color: IHG_ORANGE,
      });

      const metaText = sanitizeWinAnsi(
        `N.º de habitación: ${block.room || '—'}   |   Fecha: ${block.date || '—'}   |   Completado por: ${block.completedBy || '—'}`
      );
      const metaWidth = fontRegular.widthOfTextAtSize(metaText, 8.5);
      page.drawText(metaText, {
        x: Math.max(MARGIN_X + 85, PAGE_W - MARGIN_X - metaWidth),
        y: y + 1,
        size: 8.5,
        font: fontRegular,
        color: IHG_TEXT,
      });

      y -= 6;
      page.drawLine({
        start: { x: MARGIN_X, y },
        end: { x: PAGE_W - MARGIN_X, y },
        thickness: 0.6,
        color: IHG_LINE,
      });
      y -= 14;

      // Notas generales de la habitación
      if (block.generalNotes) {
        const noteLines = wrapTextLines(block.generalNotes, fontRegular, 8.8, USABLE_W - 6);
        ensureSpace(18 + noteLines.length * 12 + 8);

        page.drawText(
          sanitizeWinAnsi(form.general_notes_label || 'Notas (incluir el incidente y la resolución)'),
          {
            x: MARGIN_X,
            y,
            size: 10,
            font: fontBold,
            color: IHG_ORANGE,
          }
        );
        y -= 13;

        for (const line of noteLines) {
          ensureSpace(13);
          page.drawText(line, {
            x: MARGIN_X + 4,
            y,
            size: 8.8,
            font: fontRegular,
            color: IHG_TEXT,
          });
          y -= 12;
        }
        y -= 8;
      }

      // Agrupar visualmente por sección para mantenerlo compacto y ordenado
      let lastSection = '';

      for (const entry of block.items) {
        if (entry.sectionTitle !== lastSection) {
          ensureSpace(26);
          lastSection = entry.sectionTitle;
          page.drawText(sanitizeWinAnsi(entry.sectionTitle), {
            x: MARGIN_X,
            y,
            size: 10,
            font: fontBold,
            color: IHG_ORANGE,
          });
          y -= 13;
        }

        const statusLabel = entry.checked ? 'Verificado' : 'Pendiente';
        const itemTitle = sanitizeWinAnsi(`${entry.itemLabel}`);
        const titleWrapped = wrapTextLines(itemTitle, fontBold, 9, USABLE_W - 65);
        const commentLines = entry.comment
          ? wrapTextLines(entry.comment, fontRegular, 8.5, USABLE_W - 10)
          : [];

        ensureSpace(titleWrapped.length * 12 + commentLines.length * 11.5 + 14);

        const statusW = fontRegular.widthOfTextAtSize(statusLabel, 8);
        page.drawText(statusLabel, {
          x: PAGE_W - MARGIN_X - statusW,
          y,
          size: 8,
          font: fontRegular,
          color: IHG_MUTED,
        });

        for (const tLine of titleWrapped) {
          page.drawText(tLine, {
            x: MARGIN_X + 4,
            y,
            size: 9,
            font: fontBold,
            color: IHG_BLACK,
          });
          y -= 11.5;
        }

        if (commentLines.length > 0) {
          for (const line of commentLines) {
            ensureSpace(12);
            page.drawText(line, {
              x: MARGIN_X + 8,
              y,
              size: 8.5,
              font: fontRegular,
              color: IHG_TEXT,
            });
            y -= 11.5;
          }
          y -= 4;
        }

        if (entry.photos.length > 0) {
          for (let pIdx = 0; pIdx < entry.photos.length; pIdx++) {
            const photo = entry.photos[pIdx];
            const loaded = await loadPhotoForPdf(photo.url);
            if (!loaded?.dataUrl) continue;

            try {
              const jpgBytes = dataUrlToUint8Array(loaded.dataUrl);
              const embeddedImg = await pdfDoc.embedJpg(jpgBytes);
              const origW = embeddedImg.width || loaded.width || 1200;
              const origH = embeddedImg.height || loaded.height || 900;

              const maxImgW = USABLE_W;
              const maxImgH = 300;
              const ratio = Math.min(maxImgW / origW, maxImgH / origH);
              const drawW = origW * ratio;
              const drawH = origH * ratio;

              ensureSpace(drawH + 18);

              const drawX = MARGIN_X + (USABLE_W - drawW) / 2;
              const drawY = y - drawH;

              page.drawRectangle({
                x: drawX - 1.5,
                y: drawY - 1.5,
                width: drawW + 3,
                height: drawH + 3,
                borderColor: IHG_LINE,
                borderWidth: 0.75,
              });

              page.drawImage(embeddedImg, {
                x: drawX,
                y: drawY,
                width: drawW,
                height: drawH,
              });

              y = drawY - 12;
            } catch (err) {
              console.error('Error incrustando foto en pdf-lib:', err);
            }
          }
        }

        page.drawLine({
          start: { x: MARGIN_X, y: y + 4 },
          end: { x: PAGE_W - MARGIN_X, y: y + 4 },
          thickness: 0.4,
          color: IHG_LINE,
        });
        y -= 8;
      }

      y -= 8;
    }
  }

  const finalPdfBytes = await pdfDoc.save();
  const blob = new Blob([finalPdfBytes], { type: 'application/pdf' });
  triggerDownload(blob, `${buildFileBase(submission)}.pdf`);
}

// =========================================================================
// EXPORTADOR PDF PRINCIPAL
// =========================================================================
export async function exportToPDF(submission) {
  if (submission.form_id === 'ihg-room-checklist-5s') {
    try {
      await exportIHGTemplatePDF(submission);
      return;
    } catch (err) {
      console.warn('No se pudo usar la plantilla oficial IHG, usando generador estándar:', err);
    }
  }

  const form = submission.form_snapshot;
  const photosMap = submission.answers?.__photos || {};
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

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

  const tableBody = [];
  const questionsWithPhotos = [];

  (form.sections || []).forEach((section) => {
    tableBody.push([
      {
        content: section.title.toUpperCase(),
        colSpan: 3,
        styles: {
          fillColor: [255, 237, 213],
          textColor: [232, 73, 16],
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

  if (form.include_general_notes) {
    autoTable(doc, {
      startY: currentY,
      head: [[form.general_notes_label || 'Notas generales']],
      body: [[submission.general_notes?.trim() || 'Sin novedades registradas.']],
      theme: 'grid',
      headStyles: { fillColor: [255, 237, 213], textColor: [232, 73, 16], fontStyle: 'bold' },
      styles: { fontSize: 9, cellPadding: 8, textColor: [30, 41, 59] },
      margin: { left: 40, right: 40 },
    });
    currentY = doc.lastAutoTable.finalY + 16;
  }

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
      doc.setTextColor(232, 73, 16);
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

      return `<tr><td colspan="3" style="background:#ffedd5;color:#e84910;font-weight:bold;padding:8px;border:1px solid #cbd5e1;">${section.title.toUpperCase()}</td></tr>${itemsHtml}`;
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
        <p style="margin-top:0;color:#e84910;font-weight:bold;">${form.subtitle || ''}</p>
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
                <strong style="color:#e84910;">${form.general_notes_label || 'Notas'}:</strong>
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
