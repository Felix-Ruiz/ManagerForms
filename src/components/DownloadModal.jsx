import React from 'react';
import {
  X,
  FileText,
  FileSpreadsheet,
  FileCode2,
  FileType,
  Braces,
  Printer,
  CheckCircle2,
} from 'lucide-react';
import {
  exportToPDF,
  exportToExcel,
  exportToWord,
  exportToCSV,
  exportToJSON,
} from '../lib/exporters';

export default function DownloadModal({ submission, onClose }) {
  if (!submission) return null;

  const formats = [
    {
      id: 'pdf',
      label: 'Documento PDF',
      ext: '.pdf',
      desc: 'Ideal para imprimir o compartir',
      icon: FileText,
      color: 'bg-rose-50 text-rose-600 group-hover:bg-rose-600 group-hover:text-white',
      action: () => exportToPDF(submission),
    },
    {
      id: 'excel',
      label: 'Hoja de cálculo Excel',
      ext: '.xlsx',
      desc: 'Análisis de datos y filtros',
      icon: FileSpreadsheet,
      color: 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white',
      action: () => exportToExcel(submission),
    },
    {
      id: 'word',
      label: 'Documento Word',
      ext: '.doc',
      desc: 'Editable en Microsoft Word',
      icon: FileType,
      color: 'bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white',
      action: () => exportToWord(submission),
    },
    {
      id: 'csv',
      label: 'Valores separados (CSV)',
      ext: '.csv',
      desc: 'Compatible con cualquier sistema',
      icon: FileCode2,
      color: 'bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white',
      action: () => exportToCSV(submission),
    },
    {
      id: 'json',
      label: 'Datos JSON',
      ext: '.json',
      desc: 'Respaldo estructurado técnico',
      icon: Braces,
      color: 'bg-violet-50 text-violet-600 group-hover:bg-violet-600 group-hover:text-white',
      action: () => exportToJSON(submission),
    },
    {
      id: 'print',
      label: 'Imprimir ahora',
      ext: 'Print',
      desc: 'Enviar directo a impresora',
      icon: Printer,
      color: 'bg-slate-100 text-slate-700 group-hover:bg-slate-800 group-hover:text-white',
      action: () => {
        onClose();
        setTimeout(() => window.print(), 200);
      },
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4 bg-gradient-to-r from-slate-50 to-indigo-50/40">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-2xl bg-emerald-100 text-emerald-700 shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Descargar formulario</h3>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                {submission.form_title}
                {submission.room_number ? ` · Hab. ${submission.room_number}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {formats.map((fmt) => {
            const Icon = fmt.icon;
            return (
              <button
                key={fmt.id}
                type="button"
                onClick={fmt.action}
                className="group flex items-center gap-3.5 p-3.5 rounded-2xl border border-slate-200 hover:border-indigo-300 hover:shadow-md bg-white text-left transition-all"
              >
                <div className={`p-2.5 rounded-xl transition-colors shrink-0 ${fmt.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-slate-800 truncate">{fmt.label}</span>
                  </div>
                  <p className="text-xs text-slate-500 truncate">{fmt.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-200/70 transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
