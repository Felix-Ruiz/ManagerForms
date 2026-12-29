import React, { useState, useMemo } from 'react';
import {
  Plus,
  Trash2,
  Copy,
  Save,
  History,
  FileEdit,
  Download,
  Search,
  ChevronUp,
  ChevronDown,
  Eye,
  X,
  CheckCircle2,
  Clock,
  User,
  DoorOpen,
  LogOut,
  DatabaseBackup,
  Pencil,
  Loader2,
} from 'lucide-react';
import { downloadFullBackupJSON } from '../lib/storage';

const QUESTION_TYPES = [
  { value: 'checkbox_comment', label: 'Casilla + Comentario' },
  { value: 'yes_no_na', label: 'Sí / No / N/A' },
  { value: 'text', label: 'Texto corto' },
  { value: 'textarea', label: 'Párrafo extenso' },
  { value: 'number', label: 'Número' },
  { value: 'date', label: 'Fecha (Calendario)' },
  { value: 'select', label: 'Lista desplegable' },
  { value: 'radio', label: 'Opción múltiple' },
  { value: 'rating', label: 'Calificación (Estrellas)' },
];

const HEADER_FIELD_TYPES = [
  { value: 'text', label: 'Texto' },
  { value: 'date', label: 'Fecha (Calendario)' },
  { value: 'room_selector', label: 'Selector Piso y Habitación (4–13)' },
  { value: 'select', label: 'Lista desplegable' },
];

export default function AdminPanel({
  forms,
  submissions,
  adminUser,
  onLogout,
  onSaveForm,
  onDeleteForm,
  onDeleteSubmission,
  onEditSubmission,
  onOpenDownload,
}) {
  const [activeTab, setActiveTab] = useState('editor'); // 'editor' | 'history'
  const [selectedFormId, setSelectedFormId] = useState(forms[0]?.id || null);
  const [draft, setDraft] = useState(() =>
    forms[0] ? JSON.parse(JSON.stringify(forms[0])) : null
  );
  const [savedToast, setSavedToast] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterFormId, setFilterFormId] = useState('all');
  const [previewSubmission, setPreviewSubmission] = useState(null);

  const handleDownloadPdf = async (sub) => {
    if (!sub || downloadingId) return;
    setDownloadingId(sub.id);
    try {
      await onOpenDownload(sub);
    } finally {
      setDownloadingId(null);
    }
  };

  const selectFormForEdit = (form) => {
    setSelectedFormId(form.id);
    setDraft(JSON.parse(JSON.stringify(form)));
  };

  const handleCreateNewForm = async () => {
    const newForm = {
      id: `form_${Date.now()}`,
      title: 'Nuevo Formulario',
      subtitle: 'CONTROL OPERATIVO',
      description: 'Descripción o instrucciones de diligenciamiento.',
      category: 'General',
      column_header_note: '',
      header_fields: [
        {
          id: 'inspection_date',
          label: 'Fecha',
          type: 'date',
          required: true,
          placeholder: 'Seleccionar fecha',
        },
        {
          id: 'completed_by',
          label: 'Completado por',
          type: 'text',
          required: true,
          placeholder: 'Nombre de quien diligencia',
        },
      ],
      sections: [
        {
          id: `sec_${Date.now()}`,
          title: 'Sección 1',
          items: [
            {
              id: `item_${Date.now()}`,
              label: 'Primer elemento a verificar',
              type: 'checkbox_comment',
              options: [],
            },
          ],
        },
      ],
      include_general_notes: true,
      general_notes_label: 'Notas adicionales',
      footer_notes: [],
      copyright: '',
    };
    await onSaveForm(newForm);
    selectFormForEdit(newForm);
  };

  const handleDuplicateForm = async (form) => {
    const copy = {
      ...JSON.parse(JSON.stringify(form)),
      id: `form_${Date.now()}`,
      title: `${form.title} (Copia)`,
    };
    await onSaveForm(copy);
    selectFormForEdit(copy);
  };

  const handleDeleteCurrentForm = async (formId) => {
    if (forms.length <= 1) {
      alert('Debe existir al menos un formulario en el sistema.');
      return;
    }
    if (!window.confirm('¿Seguro que deseas eliminar este formulario?')) return;
    await onDeleteForm(formId);
    const remaining = forms.filter((f) => f.id !== formId);
    if (remaining[0]) selectFormForEdit(remaining[0]);
  };

  const handlePersistDraft = async () => {
    if (!draft) return;
    await onSaveForm(draft);
    setSavedToast('Cambios guardados en la nube');
    setTimeout(() => setSavedToast(''), 2500);
  };

  const addHeaderField = () => {
    setDraft((prev) => ({
      ...prev,
      header_fields: [
        ...(prev.header_fields || []),
        {
          id: `hdr_${Date.now()}`,
          label: 'Nuevo campo',
          type: 'text',
          required: false,
          placeholder: '',
          options: [],
        },
      ],
    }));
  };

  const updateHeaderField = (idx, patch) => {
    setDraft((prev) => {
      const next = [...prev.header_fields];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, header_fields: next };
    });
  };

  const removeHeaderField = (idx) => {
    setDraft((prev) => ({
      ...prev,
      header_fields: prev.header_fields.filter((_, i) => i !== idx),
    }));
  };

  const addSection = () => {
    setDraft((prev) => ({
      ...prev,
      sections: [
        ...(prev.sections || []),
        {
          id: `sec_${Date.now()}`,
          title: 'Nueva Sección',
          items: [
            {
              id: `item_${Date.now()}_1`,
              label: 'Nueva pregunta o elemento',
              type: 'checkbox_comment',
              options: [],
            },
          ],
        },
      ],
    }));
  };

  const updateSectionTitle = (sIdx, title) => {
    setDraft((prev) => {
      const sections = [...prev.sections];
      sections[sIdx] = { ...sections[sIdx], title };
      return { ...prev, sections };
    });
  };

  const removeSection = (sIdx) => {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.filter((_, i) => i !== sIdx),
    }));
  };

  const addItem = (sIdx) => {
    setDraft((prev) => {
      const sections = [...prev.sections];
      sections[sIdx] = {
        ...sections[sIdx],
        items: [
          ...sections[sIdx].items,
          {
            id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            label: 'Nuevo elemento',
            type: 'checkbox_comment',
            options: [],
          },
        ],
      };
      return { ...prev, sections };
    });
  };

  const updateItem = (sIdx, iIdx, patch) => {
    setDraft((prev) => {
      const sections = [...prev.sections];
      const items = [...sections[sIdx].items];
      items[iIdx] = { ...items[iIdx], ...patch };
      sections[sIdx] = { ...sections[sIdx], items };
      return { ...prev, sections };
    });
  };

  const moveItem = (sIdx, iIdx, dir) => {
    setDraft((prev) => {
      const sections = [...prev.sections];
      const items = [...sections[sIdx].items];
      const target = iIdx + dir;
      if (target < 0 || target >= items.length) return prev;
      [items[iIdx], items[target]] = [items[target], items[iIdx]];
      sections[sIdx] = { ...sections[sIdx], items };
      return { ...prev, sections };
    });
  };

  const removeItem = (sIdx, iIdx) => {
    setDraft((prev) => {
      const sections = [...prev.sections];
      sections[sIdx] = {
        ...sections[sIdx],
        items: sections[sIdx].items.filter((_, idx) => idx !== iIdx),
      };
      return { ...prev, sections };
    });
  };

  const filteredSubmissions = useMemo(() => {
    return submissions.filter((sub) => {
      if (filterFormId !== 'all' && sub.form_id !== filterFormId) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        (sub.form_title || '').toLowerCase().includes(q) ||
        (sub.completed_by || '').toLowerCase().includes(q) ||
        (sub.room_number || '').toLowerCase().includes(q) ||
        (sub.inspection_date || '').toLowerCase().includes(q)
      );
    });
  }, [submissions, filterFormId, searchQuery]);

  return (
    <div className="max-w-7xl mx-auto pb-16">
      {/* Cabecera del Admin y Pestañas */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Panel de Administración
          </h1>
          <p className="text-sm text-slate-500">
            Sesión iniciada como <span className="font-semibold text-slate-700">{adminUser?.email}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 rounded-2xl bg-slate-200/70">
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
                activeTab === 'editor'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileEdit className="w-4 h-4" />
              Editor
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
                activeTab === 'history'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-4 h-4" />
              Historial
              <span className="px-2 py-0.5 text-xs rounded-full bg-indigo-100 text-indigo-700">
                {submissions.length}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => downloadFullBackupJSON(forms, submissions)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
            title="Descargar copia de seguridad completa en JSON"
          >
            <DatabaseBackup className="w-4 h-4 shrink-0" />
            Backup Total
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 hover:border-rose-200 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            Salir
          </button>
        </div>
      </div>

      {/* ================= PESTAÑA 1: EDITOR ================= */}
      {activeTab === 'editor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sidebar de formularios */}
          <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Plantillas ({forms.length})
              </h2>
              <button
                type="button"
                onClick={handleCreateNewForm}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Nuevo
              </button>
            </div>

            <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-1">
              {forms.map((form) => {
                const active = selectedFormId === form.id;
                return (
                  <div
                    key={form.id}
                    onClick={() => selectFormForEdit(form)}
                    className={`p-3.5 rounded-2xl border cursor-pointer transition-colors ${
                      active
                        ? 'border-indigo-500 bg-indigo-50/60 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{form.title}</p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {form.sections?.length || 0} secciones ·{' '}
                          {(form.sections || []).reduce((acc, s) => acc + (s.items?.length || 0), 0)}{' '}
                          preguntas
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDuplicateForm(form);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-white"
                          title="Duplicar"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCurrentForm(form.id);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Área de edición */}
          {draft && (
            <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10">
                <span className="text-sm font-bold text-slate-700 truncate">
                  Editando: <span className="text-indigo-700">{draft.title}</span>
                </span>
                <div className="flex items-center gap-3">
                  {savedToast && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {savedToast}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handlePersistDraft}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    <Save className="w-4 h-4" />
                    Guardar cambios
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-8">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                      Título del formulario
                    </label>
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                      Subtítulo / Programa
                    </label>
                    <input
                      type="text"
                      value={draft.subtitle || ''}
                      onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                      Categoría
                    </label>
                    <input
                      type="text"
                      value={draft.category || ''}
                      onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                      Instrucciones / Descripción
                    </label>
                    <input
                      type="text"
                      value={draft.description || ''}
                      onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* Campos de cabecera */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-slate-800">
                      Campos de encabezado (Fecha, Habitación, Completado por)
                    </h3>
                    <button
                      type="button"
                      onClick={addHeaderField}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Añadir campo
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {(draft.header_fields || []).map((field, idx) => (
                      <div
                        key={field.id}
                        className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/60 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                      >
                        <input
                          type="text"
                          value={field.label}
                          onChange={(e) => updateHeaderField(idx, { label: e.target.value })}
                          placeholder="Etiqueta"
                          className="sm:col-span-5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                        />
                        <select
                          value={field.type}
                          onChange={(e) => updateHeaderField(idx, { type: e.target.value })}
                          className="sm:col-span-4 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium"
                        >
                          {HEADER_FIELD_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                        <label className="sm:col-span-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(field.required)}
                            onChange={(e) => updateHeaderField(idx, { required: e.target.checked })}
                            className="rounded text-indigo-600"
                          />
                          Oblig.
                        </label>
                        <button
                          type="button"
                          onClick={() => removeHeaderField(idx)}
                          className="sm:col-span-1 p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-white justify-self-end"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Secciones y preguntas */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-slate-800">
                      Secciones y preguntas
                    </h3>
                    <button
                      type="button"
                      onClick={addSection}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Nueva sección
                    </button>
                  </div>

                  {(draft.sections || []).map((section, sIdx) => (
                    <div
                      key={section.id}
                      className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50/40"
                    >
                      <div className="px-4 py-3 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={section.title}
                          onChange={(e) => updateSectionTitle(sIdx, e.target.value)}
                          className="flex-1 bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => removeSection(sIdx)}
                          className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-white"
                          title="Eliminar sección"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="p-3.5 space-y-2.5">
                        {(section.items || []).map((item, iIdx) => (
                          <div
                            key={item.id}
                            className="p-3 rounded-xl bg-white border border-slate-200 space-y-2"
                          >
                            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                              <input
                                type="text"
                                value={item.label}
                                onChange={(e) => updateItem(sIdx, iIdx, { label: e.target.value })}
                                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-indigo-500"
                              />
                              <select
                                value={item.type}
                                onChange={(e) => updateItem(sIdx, iIdx, { type: e.target.value })}
                                className="sm:w-48 px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50"
                              >
                                {QUESTION_TYPES.map((qt) => (
                                  <option key={qt.value} value={qt.value}>
                                    {qt.label}
                                  </option>
                                ))}
                              </select>
                              <div className="flex items-center gap-1 justify-end">
                                <button
                                  type="button"
                                  onClick={() => moveItem(sIdx, iIdx, -1)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                                >
                                  <ChevronUp className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveItem(sIdx, iIdx, 1)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                                >
                                  <ChevronDown className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeItem(sIdx, iIdx)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {(item.type === 'select' || item.type === 'radio') && (
                              <input
                                type="text"
                                value={(item.options || []).join(', ')}
                                onChange={(e) =>
                                  updateItem(sIdx, iIdx, {
                                    options: e.target.value
                                      .split(',')
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  })
                                }
                                placeholder="Opciones separadas por coma (ej: Excelente, Bueno, Regular)"
                                className="w-full px-3 py-1.5 rounded-lg border border-dashed border-slate-300 text-xs text-slate-600"
                              />
                            )}
                          </div>
                        ))}

                        <button
                          type="button"
                          onClick={() => addItem(sIdx)}
                          className="w-full py-2 rounded-xl border border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/40 text-xs font-bold text-slate-600 hover:text-indigo-700 flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Agregar pregunta a {section.title}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Pie de página y notas */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200">
                  <div className="sm:col-span-2 flex items-center gap-2">
                    <input
                      id="includeNotes"
                      type="checkbox"
                      checked={Boolean(draft.include_general_notes)}
                      onChange={(e) =>
                        setDraft({ ...draft, include_general_notes: e.target.checked })
                      }
                      className="rounded text-indigo-600"
                    />
                    <label htmlFor="includeNotes" className="text-sm font-semibold text-slate-700">
                      Incluir cuadro de notas generales al final
                    </label>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                      Copyright / Pie legal
                    </label>
                    <input
                      type="text"
                      value={draft.copyright || ''}
                      onChange={(e) => setDraft({ ...draft, copyright: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= PESTAÑA 2: HISTORIAL ================= */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por habitación, nombre de quien diligenció o fecha..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>

            <select
              value={filterFormId}
              onChange={(e) => setFilterFormId(e.target.value)}
              className="sm:w-64 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 focus:outline-none focus:border-indigo-500"
            >
              <option value="all">Todos los formularios</option>
              {forms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.title}
                </option>
              ))}
            </select>
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="p-12 text-center">
              <History className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-bold text-slate-700">No hay registros en el historial</p>
              <p className="text-xs text-slate-500 mt-1">
                Cuando diligencies y guardes un formulario aparecerá organizado aquí.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredSubmissions.map((sub) => {
                const isDownloading = downloadingId === sub.id;
                return (
                  <div
                    key={sub.id}
                    className="p-5 hover:bg-slate-50/80 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-extrabold text-slate-900">{sub.form_title}</h3>
                        {sub.room_number && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <DoorOpen className="w-3 h-3" />
                            Hab. {sub.room_number}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        {sub.completed_by && (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                            <User className="w-3.5 h-3.5 text-slate-400" />
                            {sub.completed_by}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {sub.inspection_date || new Date(sub.submitted_at).toLocaleDateString('es-CO')} ·{' '}
                          {new Date(sub.submitted_at).toLocaleTimeString('es-CO', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewSubmission(sub)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        Ver detalle
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditSubmission(sub)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Pencil className="w-3.5 h-3.5 shrink-0" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(sub)}
                        disabled={Boolean(downloadingId)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-70 shadow-sm transition-colors whitespace-nowrap shrink-0"
                      >
                        {isDownloading ? (
                          <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>Descargar PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm('¿Eliminar este registro del historial? (El backup en Supabase se mantiene)')) {
                            onDeleteSubmission(sub.id);
                          }
                        }}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                        title="Eliminar registro"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal de vista rápida */}
      {previewSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {previewSubmission.form_title}
                </h3>
                <p className="text-xs text-slate-500">
                  {previewSubmission.room_number ? `Hab. ${previewSubmission.room_number} · ` : ''}
                  {previewSubmission.completed_by || 'Sin responsable'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSubmission(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {(previewSubmission.form_snapshot?.sections || []).map((sec) => (
                <div key={sec.id} className="space-y-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                    {sec.title}
                  </h4>
                  <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100">
                    {(sec.items || []).map((item) => {
                      const ans = previewSubmission.answers?.[item.id];
                      const isChecked = item.type === 'checkbox_comment' && ans?.checked;
                      const comment = item.type === 'checkbox_comment' ? ans?.comment : '';
                      return (
                        <div key={item.id} className="p-3 text-xs flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800">{item.label}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold shrink-0 ${
                                isChecked
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : item.type === 'checkbox_comment'
                                  ? 'bg-slate-100 text-slate-500'
                                  : 'bg-indigo-50 text-indigo-700'
                              }`}
                            >
                              {item.type === 'checkbox_comment'
                                ? isChecked
                                  ? 'Verificado'
                                  : 'Pendiente'
                                : ans || 'Sin respuesta'}
                            </span>
                          </div>
                          {comment && (
                            <p className="text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-100">
                              {comment}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              {previewSubmission.general_notes && (
                <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs">
                  <p className="font-bold text-amber-900 mb-1">Notas generales:</p>
                  <p className="text-amber-800 whitespace-pre-wrap">
                    {previewSubmission.general_notes}
                  </p>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const subToEdit = previewSubmission;
                  setPreviewSubmission(null);
                  onEditSubmission(subToEdit);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <Pencil className="w-4 h-4 shrink-0" />
                Editar registro
              </button>
              <button
                type="button"
                onClick={() => handleDownloadPdf(previewSubmission)}
                disabled={Boolean(downloadingId)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-70 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                {downloadingId === previewSubmission.id ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" />
                )}
                <span>Descargar PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
