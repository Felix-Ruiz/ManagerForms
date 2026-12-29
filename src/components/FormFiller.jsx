import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  CheckCircle2,
  Save,
  Download,
  RotateCcw,
  Star,
  MessageSquare,
  Sparkles,
  User,
  AlertTriangle,
  FileClock,
  Trash2,
  X,
  Camera,
  ImagePlus,
  Loader2,
  Plus,
  DoorOpen,
} from 'lucide-react';
import RoomSelector from './RoomSelector';
import DatePickerField from './DatePickerField';
import { uploadQuestionPhoto } from '../lib/photos';

function autoResizeTextarea(e) {
  e.target.style.height = 'auto';
  e.target.style.height = `${e.target.scrollHeight}px`;
}

export function getDraftKey(formId) {
  return `managerforms_draft_${formId}`;
}

function buildInitialHeaderValues(form) {
  const initial = {};
  (form.header_fields || []).forEach((f) => {
    if (f.type === 'date') {
      const now = new Date();
      const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;
      initial[f.id] = iso;
    } else {
      initial[f.id] = '';
    }
  });
  return initial;
}

export default function FormFiller({
  form,
  editingSubmission = null,
  onBack,
  onSaveSubmission,
  onOpenDownload,
  pendingNav,
  onCompleteNav,
  onCancelNav,
}) {
  const isEditingExisting = Boolean(editingSubmission);
  const isIHGForm = form.id === 'ihg-room-checklist-5s';
  const draftKey = getDraftKey(form.id);

  // Estado de Habitación 1
  const [headerValues, setHeaderValues] = useState(() =>
    editingSubmission?.header_values
      ? { ...buildInitialHeaderValues(form), ...editingSubmission.header_values }
      : buildInitialHeaderValues(form)
  );
  const [answers, setAnswers] = useState(() => {
    if (!editingSubmission?.answers) return {};
    const { __room2, ...rest } = editingSubmission.answers;
    return rest;
  });
  const [generalNotes, setGeneralNotes] = useState(() => editingSubmission?.general_notes || '');

  // Estado de Habitación 2 (opcional en el mismo formulario IHG)
  const [room2Enabled, setRoom2Enabled] = useState(() =>
    Boolean(editingSubmission?.answers?.__room2?.enabled)
  );
  const [activeRoomTab, setActiveRoomTab] = useState(1); // 1 | 2
  const [room2HeaderValues, setRoom2HeaderValues] = useState(() =>
    editingSubmission?.answers?.__room2?.header_values
      ? { ...buildInitialHeaderValues(form), ...editingSubmission.answers.__room2.header_values }
      : buildInitialHeaderValues(form)
  );
  const [room2Answers, setRoom2Answers] = useState(
    () => editingSubmission?.answers?.__room2?.answers || {}
  );
  const [room2GeneralNotes, setRoom2GeneralNotes] = useState(
    () => editingSubmission?.answers?.__room2?.general_notes || ''
  );

  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [lastSavedSubmission, setLastSavedSubmission] = useState(() => editingSubmission || null);
  const [errorMsg, setErrorMsg] = useState('');

  // Estados de fotos
  const [uploadingItemId, setUploadingItemId] = useState(null);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);

  // Estados de borrador y modales propios del sistema
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState(null);
  const [foundDraft, setFoundDraft] = useState(null);
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [exitTargetAction, setExitTargetAction] = useState(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const hasUnsavedRef = useRef(false);
  const onBackRef = useRef(onBack);
  const historyGuardPushedRef = useRef(false);

  useEffect(() => {
    hasUnsavedRef.current = hasUnsavedChanges;
  }, [hasUnsavedChanges]);

  useEffect(() => {
    onBackRef.current = onBack;
  }, [onBack]);

  const currentHeaderValues = activeRoomTab === 1 ? headerValues : room2HeaderValues;
  const currentAnswers = activeRoomTab === 1 ? answers : room2Answers;
  const currentGeneralNotes = activeRoomTab === 1 ? generalNotes : room2GeneralNotes;

  const persistDraftNow = (
    nextH1,
    nextA1,
    nextN1,
    nextR2Enabled = room2Enabled,
    nextH2 = room2HeaderValues,
    nextA2 = room2Answers,
    nextN2 = room2GeneralNotes
  ) => {
    if (isEditingExisting) return;
    try {
      const nowIso = new Date().toISOString();
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          headerValues: nextH1,
          answers: nextA1,
          generalNotes: nextN1,
          room2: {
            enabled: nextR2Enabled,
            header_values: nextH2,
            answers: nextA2,
            general_notes: nextN2,
          },
          updatedAt: nowIso,
        })
      );
      setDraftSavedAt(nowIso);
    } catch (err) {
      console.error('Error guardando borrador automático:', err);
    }
  };

  useEffect(() => {
    if (isEditingExisting) return;
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.answers || parsed.generalNotes || parsed.headerValues)) {
          setFoundDraft(parsed);
        }
      }
    } catch {
      // Ignorar si el borrador está corrupto
    }
  }, [draftKey, isEditingExisting]);

  useEffect(() => {
    if (!pendingNav) return;
    if (hasUnsavedRef.current) {
      setExitTargetAction('nav');
      setExitModalOpen(true);
    } else {
      onCompleteNav?.();
    }
  }, [pendingNav, onCompleteNav]);

  useEffect(() => {
    if (!historyGuardPushedRef.current) {
      window.history.pushState({ managerformsGuard: form.id }, '');
      historyGuardPushedRef.current = true;
    }

    const handlePopState = () => {
      if (hasUnsavedRef.current) {
        window.history.pushState({ managerformsGuard: form.id }, '');
        setExitTargetAction('back');
        setExitModalOpen(true);
      } else {
        historyGuardPushedRef.current = false;
        onBackRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [form.id]);

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (!hasUnsavedRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const { totalItems, completedItems, progressPercent } = useMemo(() => {
    let total = 0;
    let done = 0;
    (form.sections || []).forEach((sec) => {
      (sec.items || []).forEach((item) => {
        total += 1;
        const ans = currentAnswers[item.id];
        if (item.type === 'checkbox_comment') {
          if (ans?.checked) done += 1;
        } else if (ans !== undefined && ans !== null && String(ans).trim() !== '') {
          done += 1;
        }
      });
    });
    return {
      totalItems: total,
      completedItems: done,
      progressPercent: total > 0 ? Math.round((done / total) * 100) : 0,
    };
  }, [form, currentAnswers]);

  const markDirty = () => {
    hasUnsavedRef.current = true;
    setHasUnsavedChanges(true);
  };

  const updateHeaderValue = (fieldId, val) => {
    markDirty();
    if (activeRoomTab === 1) {
      const nextH1 = { ...headerValues, [fieldId]: val };
      setHeaderValues(nextH1);
      persistDraftNow(nextH1, answers, generalNotes);
    } else {
      const nextH2 = { ...room2HeaderValues, [fieldId]: val };
      setRoom2HeaderValues(nextH2);
      persistDraftNow(headerValues, answers, generalNotes, room2Enabled, nextH2, room2Answers, room2GeneralNotes);
    }
  };

  const updateCheckboxComment = (itemId, patch) => {
    markDirty();
    if (activeRoomTab === 1) {
      const nextA1 = {
        ...answers,
        [itemId]: {
          checked: answers[itemId]?.checked || false,
          comment: answers[itemId]?.comment || '',
          ...patch,
        },
      };
      setAnswers(nextA1);
      persistDraftNow(headerValues, nextA1, generalNotes);
    } else {
      const nextA2 = {
        ...room2Answers,
        [itemId]: {
          checked: room2Answers[itemId]?.checked || false,
          comment: room2Answers[itemId]?.comment || '',
          ...patch,
        },
      };
      setRoom2Answers(nextA2);
      persistDraftNow(headerValues, answers, generalNotes, room2Enabled, room2HeaderValues, nextA2, room2GeneralNotes);
    }
  };

  const updateSimpleAnswer = (itemId, val) => {
    markDirty();
    if (activeRoomTab === 1) {
      const nextA1 = { ...answers, [itemId]: val };
      setAnswers(nextA1);
      persistDraftNow(headerValues, nextA1, generalNotes);
    } else {
      const nextA2 = { ...room2Answers, [itemId]: val };
      setRoom2Answers(nextA2);
      persistDraftNow(headerValues, answers, generalNotes, room2Enabled, room2HeaderValues, nextA2, room2GeneralNotes);
    }
  };

  const toggleAllInSection = (section) => {
    const checkableItems = (section.items || []).filter((i) => i.type === 'checkbox_comment');
    if (checkableItems.length === 0) return;

    markDirty();
    const targetAnswers = activeRoomTab === 1 ? answers : room2Answers;
    const allChecked = checkableItems.every((i) => targetAnswers[i.id]?.checked);
    const nextAnswers = { ...targetAnswers };
    checkableItems.forEach((item) => {
      nextAnswers[item.id] = {
        checked: !allChecked,
        comment: targetAnswers[item.id]?.comment || '',
      };
    });

    if (activeRoomTab === 1) {
      setAnswers(nextAnswers);
      persistDraftNow(headerValues, nextAnswers, generalNotes);
    } else {
      setRoom2Answers(nextAnswers);
      persistDraftNow(headerValues, answers, generalNotes, room2Enabled, room2HeaderValues, nextAnswers, room2GeneralNotes);
    }
  };

  const updateGeneralNotes = (val) => {
    markDirty();
    if (activeRoomTab === 1) {
      setGeneralNotes(val);
      persistDraftNow(headerValues, answers, val);
    } else {
      setRoom2GeneralNotes(val);
      persistDraftNow(headerValues, answers, generalNotes, room2Enabled, room2HeaderValues, room2Answers, val);
    }
  };

  const handleAddPhotos = async (itemId, fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    const savedScrollY = window.scrollY;
    const restoreScroll = () => {
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedScrollY, behavior: 'instant' });
      });
    };

    const currentTab = activeRoomTab;
    setUploadingItemId(itemId);
    restoreScroll();

    try {
      const uploaded = [];
      for (const file of files) {
        const photoObj = await uploadQuestionPhoto(
          file,
          form.id,
          currentTab === 1 ? itemId : `r2_${itemId}`
        );
        uploaded.push(photoObj);
      }

      markDirty();
      if (currentTab === 1) {
        setAnswers((prev) => {
          const currentPhotosMap = prev.__photos || {};
          const existingList = currentPhotosMap[itemId] || [];
          const nextAnswers = {
            ...prev,
            __photos: {
              ...currentPhotosMap,
              [itemId]: [...existingList, ...uploaded],
            },
          };
          persistDraftNow(headerValues, nextAnswers, generalNotes);
          return nextAnswers;
        });
      } else {
        setRoom2Answers((prev) => {
          const currentPhotosMap = prev.__photos || {};
          const existingList = currentPhotosMap[itemId] || [];
          const nextAnswers = {
            ...prev,
            __photos: {
              ...currentPhotosMap,
              [itemId]: [...existingList, ...uploaded],
            },
          };
          persistDraftNow(headerValues, answers, generalNotes, room2Enabled, room2HeaderValues, nextAnswers, room2GeneralNotes);
          return nextAnswers;
        });
      }
    } finally {
      setUploadingItemId(null);
      restoreScroll();
      setTimeout(restoreScroll, 80);
    }
  };

  const handleRemovePhoto = (itemId, photoId) => {
    markDirty();
    if (activeRoomTab === 1) {
      setAnswers((prev) => {
        const currentPhotosMap = prev.__photos || {};
        const updatedList = (currentPhotosMap[itemId] || []).filter((p) => p.id !== photoId);
        const nextAnswers = {
          ...prev,
          __photos: {
            ...currentPhotosMap,
            [itemId]: updatedList,
          },
        };
        persistDraftNow(headerValues, nextAnswers, generalNotes);
        return nextAnswers;
      });
    } else {
      setRoom2Answers((prev) => {
        const currentPhotosMap = prev.__photos || {};
        const updatedList = (currentPhotosMap[itemId] || []).filter((p) => p.id !== photoId);
        const nextAnswers = {
          ...prev,
          __photos: {
            ...currentPhotosMap,
            [itemId]: updatedList,
          },
        };
        persistDraftNow(headerValues, answers, generalNotes, room2Enabled, room2HeaderValues, nextAnswers, room2GeneralNotes);
        return nextAnswers;
      });
    }
  };

  const handleToggleRoom2 = () => {
    markDirty();
    if (!room2Enabled) {
      setRoom2Enabled(true);
      setActiveRoomTab(2);
      persistDraftNow(headerValues, answers, generalNotes, true, room2HeaderValues, room2Answers, room2GeneralNotes);
    } else {
      setRoom2Enabled(false);
      setActiveRoomTab(1);
      persistDraftNow(headerValues, answers, generalNotes, false, room2HeaderValues, room2Answers, room2GeneralNotes);
    }
  };

  const buildCurrentSubmission = () => {
    const roomField = (form.header_fields || []).find((f) => f.type === 'room_selector');
    const dateField = (form.header_fields || []).find((f) => f.type === 'date');
    const completedByField = (form.header_fields || []).find(
      (f) => f.id === 'completed_by' || f.label.toLowerCase().includes('completado')
    );

    const combinedAnswers = { ...answers };
    if (isIHGForm && room2Enabled) {
      combinedAnswers.__room2 = {
        enabled: true,
        header_values: room2HeaderValues,
        answers: room2Answers,
        general_notes: room2GeneralNotes,
      };
    } else {
      delete combinedAnswers.__room2;
    }

    const r1Number = roomField ? headerValues[roomField.id] || '' : '';
    const r2Number =
      isIHGForm && room2Enabled && roomField ? room2HeaderValues[roomField.id] || '' : '';
    const displayRoomNumber = r2Number ? `${r1Number} / ${r2Number}` : r1Number;

    return {
      id: editingSubmission?.id || `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      form_id: form.id,
      form_title: form.title,
      form_snapshot: form,
      header_values: headerValues,
      answers: combinedAnswers,
      general_notes: generalNotes,
      room_number: displayRoomNumber,
      inspection_date: dateField ? headerValues[dateField.id] || '' : '',
      completed_by: completedByField ? headerValues[completedByField.id] || '' : '',
      submitted_at: editingSubmission?.submitted_at || new Date().toISOString(),
    };
  };

  const clearDraftStorage = () => {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // Ignorar
    }
    setDraftSavedAt(null);
  };

  const handleRestoreDraft = () => {
    if (!foundDraft) return;
    if (foundDraft.headerValues) setHeaderValues(foundDraft.headerValues);
    if (foundDraft.answers) setAnswers(foundDraft.answers);
    if (foundDraft.generalNotes !== undefined) setGeneralNotes(foundDraft.generalNotes);
    if (foundDraft.room2) {
      setRoom2Enabled(Boolean(foundDraft.room2.enabled));
      if (foundDraft.room2.header_values) setRoom2HeaderValues(foundDraft.room2.header_values);
      if (foundDraft.room2.answers) setRoom2Answers(foundDraft.room2.answers);
      if (foundDraft.room2.general_notes !== undefined) {
        setRoom2GeneralNotes(foundDraft.room2.general_notes);
      }
    }
    setDraftSavedAt(foundDraft.updatedAt || null);
    hasUnsavedRef.current = true;
    setHasUnsavedChanges(true);
    setFoundDraft(null);
  };

  const handleDiscardFoundDraft = () => {
    clearDraftStorage();
    setFoundDraft(null);
  };

  const handleConfirmReset = () => {
    setHeaderValues(buildInitialHeaderValues(form));
    setAnswers({});
    setGeneralNotes('');
    setRoom2Enabled(false);
    setActiveRoomTab(1);
    setRoom2HeaderValues(buildInitialHeaderValues(form));
    setRoom2Answers({});
    setRoom2GeneralNotes('');
    setLastSavedSubmission(null);
    setSavedNotice(false);
    setErrorMsg('');
    hasUnsavedRef.current = false;
    setHasUnsavedChanges(false);
    clearDraftStorage();
    setResetModalOpen(false);
  };

  const handleRequestBack = () => {
    if (hasUnsavedRef.current) {
      setExitTargetAction('back');
      setExitModalOpen(true);
    } else {
      onBack();
    }
  };

  const executePendingExit = () => {
    setExitModalOpen(false);
    historyGuardPushedRef.current = false;
    if (exitTargetAction === 'nav') {
      onCompleteNav?.();
    } else {
      onBack();
    }
  };

  const handleSaveDraftAndExit = () => {
    persistDraftNow(headerValues, answers, generalNotes);
    hasUnsavedRef.current = false;
    setHasUnsavedChanges(false);
    executePendingExit();
  };

  const handleDiscardAndExit = () => {
    clearDraftStorage();
    hasUnsavedRef.current = false;
    setHasUnsavedChanges(false);
    executePendingExit();
  };

  const handleCancelExit = () => {
    setExitModalOpen(false);
    if (exitTargetAction === 'nav') {
      onCancelNav?.();
    }
    setExitTargetAction(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    for (const field of form.header_fields || []) {
      if (field.required && !String(headerValues[field.id] || '').trim()) {
        setActiveRoomTab(1);
        setErrorMsg(`Por favor completa el campo "${field.label}" en la Habitación 1 antes de guardar.`);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }

    setSaving(true);
    try {
      const submission = buildCurrentSubmission();
      await onSaveSubmission(submission, isEditingExisting);
      setLastSavedSubmission(submission);
      hasUnsavedRef.current = false;
      setHasUnsavedChanges(false);
      if (!isEditingExisting) clearDraftStorage();
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenDownloadOptions = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const payload = lastSavedSubmission || buildCurrentSubmission();
      await onOpenDownload(payload);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const photosMap = currentAnswers.__photos || {};

  return (
    <div className="max-w-5xl mx-auto pb-16">
      {/* Barra superior de acciones */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 no-print">
        <button
          type="button"
          onClick={handleRequestBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:border-slate-300 shadow-sm transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          {isEditingExisting ? 'Volver al historial' : 'Volver a formularios'}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {isEditingExisting && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 whitespace-nowrap">
              Editando registro guardado
            </span>
          )}

          {!isEditingExisting && draftSavedAt && hasUnsavedChanges && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 whitespace-nowrap">
              <FileClock className="w-3.5 h-3.5 shrink-0" />
              Borrador guardado{' '}
              {new Date(draftSavedAt).toLocaleTimeString('es-CO', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}

          {!isEditingExisting && (
            <button
              type="button"
              onClick={() => setResetModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:text-rose-600 bg-white border border-slate-200 hover:border-rose-200 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              Limpiar
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenDownloadOptions}
            disabled={downloadingPdf}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-70 transition-colors whitespace-nowrap shrink-0"
          >
            {downloadingPdf ? (
              <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
            ) : (
              <Download className="w-4 h-4 shrink-0" />
            )}
            <span>Descargar PDF</span>
          </button>
        </div>
      </div>

      {/* Tarjeta principal del formulario */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-200/80 overflow-hidden"
      >
        {/* Cabecera estilo editorial/hotelero con acento naranja IHG */}
        <div className="relative bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white px-6 sm:px-10 py-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              {form.subtitle && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase bg-orange-500/20 text-orange-300 border border-orange-400/35 mb-3">
                  <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                  {form.subtitle}
                </span>
              )}
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {form.title}
              </h1>
              {form.description && (
                <p className="text-sm text-slate-300 mt-1.5">{form.description}</p>
              )}
            </div>

            {/* Indicador de progreso */}
            <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 min-w-[200px] shrink-0">
              <div className="flex items-center justify-between text-xs font-semibold text-orange-100 mb-2">
                <span>
                  Progreso {isIHGForm && room2Enabled ? `(Hab. ${activeRoomTab})` : 'de verificación'}
                </span>
                <span className="text-white font-bold">{progressPercent}%</span>
              </div>
              <div className="w-full h-2 bg-slate-900/50 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-orange-400 to-emerald-400 rounded-full transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-300 mt-1.5">
                {completedItems} de {totalItems} elementos completados
              </p>
            </div>
          </div>
        </div>

        {/* Selector de 2da Habitación Opcional (solo para IHG) */}
        {isIHGForm && (
          <div className="px-6 sm:px-10 py-3.5 bg-slate-100/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
              <button
                type="button"
                onClick={() => setActiveRoomTab(1)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  activeRoomTab === 1
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <DoorOpen className="w-3.5 h-3.5" />
                Habitación 1 {headerValues.room_number ? `(${headerValues.room_number})` : ''}
              </button>

              {room2Enabled && (
                <button
                  type="button"
                  onClick={() => setActiveRoomTab(2)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    activeRoomTab === 2
                      ? 'bg-[#D9531E] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <DoorOpen className="w-3.5 h-3.5" />
                  Habitación 2{' '}
                  {room2HeaderValues.room_number ? `(${room2HeaderValues.room_number})` : '(Opcional)'}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleToggleRoom2}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                room2Enabled
                  ? 'bg-white text-rose-600 border-rose-200 hover:bg-rose-50'
                  : 'bg-white text-[#D9531E] border-orange-200 hover:bg-orange-50'
              }`}
            >
              {room2Enabled ? (
                <>
                  <X className="w-3.5 h-3.5" />
                  Quitar 2.ª habitación
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  Agregar 2.ª habitación (opcional)
                </>
              )}
            </button>
          </div>
        )}

        {/* Alerta de validación */}
        {errorMsg && (
          <div className="mx-6 sm:mx-10 mt-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
            {errorMsg}
          </div>
        )}

        {/* Campos de Cabecera */}
        <div className="px-6 sm:px-10 py-7 bg-slate-50/70 border-b border-slate-200/80">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {(form.header_fields || []).map((field) => {
              const isFullWidth = field.type === 'room_selector';
              return (
                <div key={`${activeRoomTab}-${field.id}`} className={isFullWidth ? 'md:col-span-2' : ''}>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                    {field.label}
                    {field.required && activeRoomTab === 1 && (
                      <span className="text-[#D9531E] ml-1">*</span>
                    )}
                  </label>

                  {field.type === 'room_selector' && (
                    <RoomSelector
                      value={currentHeaderValues[field.id] || ''}
                      onChange={(val) => updateHeaderValue(field.id, val)}
                    />
                  )}

                  {field.type === 'date' && (
                    <DatePickerField
                      value={currentHeaderValues[field.id] || ''}
                      onChange={(val) => updateHeaderValue(field.id, val)}
                      placeholder={field.placeholder}
                    />
                  )}

                  {field.type === 'text' && (
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={currentHeaderValues[field.id] || ''}
                        onChange={(e) => updateHeaderValue(field.id, e.target.value)}
                        placeholder={field.placeholder || `Ingresa ${field.label.toLowerCase()}`}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 font-medium placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                      />
                    </div>
                  )}

                  {field.type === 'select' && (
                    <select
                      value={currentHeaderValues[field.id] || ''}
                      onChange={(e) => updateHeaderValue(field.id, e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 font-medium focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="">Seleccionar...</option>
                      {(field.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Nota de criterio de verificación */}
        {form.column_header_note && (
          <div className="px-6 sm:px-10 py-3 bg-orange-50/80 border-b border-orange-200/80 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <span className="text-[#D9531E] uppercase tracking-wide">Elementos / Área</span>
            <span className="text-orange-800">{form.column_header_note}</span>
          </div>
        )}

        {/* Secciones del formulario */}
        <div className="px-6 sm:px-10 py-8 space-y-8">
          {(form.sections || []).map((section) => {
            const checkableItems = (section.items || []).filter(
              (i) => i.type === 'checkbox_comment'
            );
            const allChecked =
              checkableItems.length > 0 &&
              checkableItems.every((i) => currentAnswers[i.id]?.checked);

            return (
              <section
                key={section.id}
                className="rounded-2xl border border-slate-200/90 overflow-hidden bg-white shadow-sm"
              >
                {/* Encabezado de sección */}
                <div className="px-5 py-3.5 bg-orange-50/40 border-b border-orange-100 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-extrabold text-[#D9531E] tracking-tight">
                    {section.title}
                  </h2>
                  {checkableItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleAllInSection(section)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors no-print ${
                        allChecked
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-white text-slate-600 border border-slate-200 hover:border-orange-300 hover:text-[#D9531E]'
                      }`}
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      {allChecked ? 'Desmarcar sección' : 'Marcar todo'}
                    </button>
                  )}
                </div>

                {/* Lista de ítems */}
                <div className="divide-y divide-slate-100">
                  {(section.items || []).map((item) => {
                    const ans = currentAnswers[item.id];
                    const itemPhotos = photosMap[item.id] || [];
                    const isUploadingThis = uploadingItemId === item.id;

                    return (
                      <div
                        key={item.id}
                        className={`p-4 sm:px-5 transition-colors space-y-3 ${
                          item.type === 'checkbox_comment' && ans?.checked
                            ? 'bg-emerald-50/35'
                            : 'hover:bg-slate-50/60'
                        }`}
                      >
                        {item.type === 'checkbox_comment' && (
                          <div className="flex flex-col lg:flex-row lg:items-start gap-3.5">
                            <label className="flex items-start gap-3.5 lg:w-[46%] cursor-pointer select-none pt-1">
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={Boolean(ans?.checked)}
                                onClick={() =>
                                  updateCheckboxComment(item.id, { checked: !ans?.checked })
                                }
                                className={`mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors ${
                                  ans?.checked
                                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm shadow-emerald-600/30'
                                    : 'bg-white border-slate-300 hover:border-[#D9531E]'
                                }`}
                              >
                                {ans?.checked && <Check className="w-4 h-4 stroke-[3]" />}
                              </button>
                              <span
                                className={`text-sm leading-snug font-medium transition-colors ${
                                  ans?.checked ? 'text-slate-900 font-semibold' : 'text-slate-700'
                                }`}
                              >
                                {item.label}
                              </span>
                            </label>

                            <div className="lg:w-[54%] relative">
                              <MessageSquare className="w-4 h-4 text-slate-300 absolute left-3 top-2.5 pointer-events-none" />
                              <textarea
                                rows={1}
                                value={ans?.comment || ''}
                                onInput={autoResizeTextarea}
                                onChange={(e) =>
                                  updateCheckboxComment(item.id, { comment: e.target.value })
                                }
                                placeholder="Añadir comentario u observación (opcional)..."
                                className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 bg-white/90 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 resize-none overflow-hidden transition-all"
                              />
                            </div>
                          </div>
                        )}

                        {item.type === 'yes_no_na' && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <span className="text-sm font-medium text-slate-800">{item.label}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              {['Sí', 'No', 'N/A'].map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => updateSimpleAnswer(item.id, opt)}
                                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                                    ans === opt
                                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                      : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {item.type === 'text' && (
                          <div className="space-y-2">
                            <label className="block text-sm font-medium text-slate-800">
                              {item.label}
                            </label>
                            <input
                              type="text"
                              value={ans || ''}
                              onChange={(e) => updateSimpleAnswer(item.id, e.target.value)}
                              placeholder="Escribe tu respuesta..."
                              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                            />
                          </div>
                        )}

                        {item.type === 'textarea' && (
                          <div className="space-y-2">
                            <label className="block text-sm font-medium text-slate-800">
                              {item.label}
                            </label>
                            <textarea
                              rows={2}
                              value={ans || ''}
                              onInput={autoResizeTextarea}
                              onChange={(e) => updateSimpleAnswer(item.id, e.target.value)}
                              placeholder="Escribe detalles extensos aquí..."
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 resize-none overflow-hidden"
                            />
                          </div>
                        )}

                        {item.type === 'number' && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <label className="text-sm font-medium text-slate-800">{item.label}</label>
                            <input
                              type="number"
                              value={ans || ''}
                              onChange={(e) => updateSimpleAnswer(item.id, e.target.value)}
                              className="w-full sm:w-40 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                        )}

                        {item.type === 'date' && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <label className="text-sm font-medium text-slate-800">{item.label}</label>
                            <div className="w-full sm:w-64">
                              <DatePickerField
                                value={ans || ''}
                                onChange={(val) => updateSimpleAnswer(item.id, val)}
                              />
                            </div>
                          </div>
                        )}

                        {item.type === 'select' && (
                          <div className="space-y-2">
                            <label className="block text-sm font-medium text-slate-800">
                              {item.label}
                            </label>
                            <select
                              value={ans || ''}
                              onChange={(e) => updateSimpleAnswer(item.id, e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-indigo-500"
                            >
                              <option value="">Seleccionar una opción...</option>
                              {(item.options || []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {item.type === 'radio' && (
                          <div className="space-y-2.5">
                            <p className="text-sm font-medium text-slate-800">{item.label}</p>
                            <div className="flex flex-wrap gap-2">
                              {(item.options || []).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => updateSimpleAnswer(item.id, opt)}
                                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                                    ans === opt
                                      ? 'bg-indigo-600 text-white border-indigo-600'
                                      : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                                  }`}
                                >
                                  {opt}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {item.type === 'rating' && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <span className="text-sm font-medium text-slate-800">{item.label}</span>
                            <div className="flex items-center gap-1">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() => updateSimpleAnswer(item.id, star)}
                                  className="p-1 transition-transform hover:scale-110"
                                >
                                  <Star
                                    className={`w-6 h-6 ${
                                      Number(ans) >= star
                                        ? 'fill-amber-400 text-amber-400'
                                        : 'text-slate-300'
                                    }`}
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Barra de evidencia fotográfica (sin salto de scroll en móvil/tablet) */}
                        <div className="flex flex-wrap items-center gap-2 pt-1 no-print">
                          <label className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer transition-colors overflow-hidden">
                            <Camera className="w-3.5 h-3.5" />
                            <span>Tomar foto</span>
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              tabIndex={-1}
                              className="sr-only"
                              onClick={(e) => e.currentTarget.blur()}
                              onChange={(e) => {
                                e.currentTarget.blur();
                                handleAddPhotos(item.id, e.target.files);
                                e.target.value = '';
                              }}
                            />
                          </label>

                          <label className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer transition-colors overflow-hidden">
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>Adjuntar fotos</span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              tabIndex={-1}
                              className="sr-only"
                              onClick={(e) => e.currentTarget.blur()}
                              onChange={(e) => {
                                e.currentTarget.blur();
                                handleAddPhotos(item.id, e.target.files);
                                e.target.value = '';
                              }}
                            />
                          </label>

                          {isUploadingThis && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              Procesando...
                            </span>
                          )}

                          {itemPhotos.length > 0 && !isUploadingThis && (
                            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                              {itemPhotos.length} {itemPhotos.length === 1 ? 'foto' : 'fotos'}
                            </span>
                          )}
                        </div>

                        {/* Cuadrícula organizada de fotos adjuntas */}
                        {itemPhotos.length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 pt-1">
                            {itemPhotos.map((photo, idx) => (
                              <div
                                key={photo.id}
                                className="group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]"
                              >
                                <img
                                  src={photo.url}
                                  alt={`Evidencia ${idx + 1} - ${item.label}`}
                                  onClick={() =>
                                    setLightboxPhoto({
                                      url: photo.url,
                                      title: `${item.label} — Foto ${idx + 1}`,
                                    })
                                  }
                                  className="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform duration-200"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleRemovePhoto(item.id, photo.id)}
                                  className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-slate-900/75 text-white hover:bg-rose-600 transition-colors no-print"
                                  title="Eliminar foto"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {/* Notas generales */}
          {form.include_general_notes && (
            <div className="rounded-2xl border border-orange-200/80 bg-orange-50/30 p-5">
              <label className="block text-sm font-extrabold text-[#D9531E] mb-2">
                {form.general_notes_label || 'Notas (incluir el incidente y la resolución)'}
              </label>
              <textarea
                rows={3}
                value={currentGeneralNotes}
                onInput={autoResizeTextarea}
                onChange={(e) => updateGeneralNotes(e.target.value)}
                placeholder="Describe cualquier incidente encontrado y cómo fue resuelto..."
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 resize-none overflow-hidden"
              />
            </div>
          )}

          {/* Leyendas y Copyright */}
          {((form.footer_notes && form.footer_notes.length > 0) || form.copyright) && (
            <div className="pt-4 border-t border-slate-200/80 space-y-1 text-xs text-slate-500">
              {(form.footer_notes || []).map((note, idx) => (
                <p key={idx}>{note}</p>
              ))}
              {form.copyright && (
                <p className="pt-2 font-semibold text-slate-600">{form.copyright}</p>
              )}
            </div>
          )}
        </div>

        {/* Barra inferior con botones separados y compactos de Descargar PDF y Guardar */}
        <div className="px-6 sm:px-10 py-5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2 text-xs">
            {savedNotice ? (
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {isEditingExisting
                  ? 'Registro actualizado en la base de datos'
                  : 'Formulario guardado en la base de datos'}
              </span>
            ) : (
              <span className="text-slate-500">
                Guarda tu registro en la base de datos o descárgalo en PDF.
              </span>
            )}
          </div>

          <div className="w-full sm:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenDownloadOptions}
              disabled={downloadingPdf}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-indigo-50 disabled:opacity-70 text-indigo-700 border border-indigo-200 text-sm font-bold shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              {downloadingPdf ? (
                <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
              ) : (
                <Download className="w-4 h-4 shrink-0" />
              )}
              <span>Descargar PDF</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-bold shadow-lg shadow-indigo-600/25 transition-colors whitespace-nowrap shrink-0"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>{saving ? 'Guardando...' : isEditingExisting ? 'Guardar cambios' : 'Guardar'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* ================= MODAL VISTA AMPLIADA DE FOTO ================= */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full bg-white rounded-3xl overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-slate-800 truncate">{lightboxPhoto.title}</p>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-900 flex items-center justify-center max-h-[80vh]">
              <img
                src={lightboxPhoto.url}
                alt={lightboxPhoto.title}
                className="max-h-[74vh] w-auto object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 1: RECUPERAR BORRADOR ================= */}
      {foundDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-6">
              <div className="w-12 h-12 rounded-2xl bg-orange-100 text-[#D9531E] flex items-center justify-center mb-4">
                <FileClock className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">
                Borrador encontrado
              </h3>
              <p className="text-sm text-slate-600 mt-1.5">
                Tienes información sin finalizar guardada automáticamente
                {foundDraft.updatedAt
                  ? ` el ${new Date(foundDraft.updatedAt).toLocaleDateString('es-CO')} a las ${new Date(
                      foundDraft.updatedAt
                    ).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}`
                  : ''}
                . ¿Deseas continuar donde quedaste?
              </p>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                onClick={handleDiscardFoundDraft}
                className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 hover:text-rose-600 hover:bg-rose-50 transition-colors"
              >
                Descartar y empezar nuevo
              </button>
              <button
                type="button"
                onClick={handleRestoreDraft}
                className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-colors"
              >
                Continuar borrador
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 2: SALIR CON CAMBIOS SIN GUARDAR ================= */}
      {exitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mb-4">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <button
                  type="button"
                  onClick={handleCancelExit}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">
                Tienes cambios sin guardar
              </h3>
              <p className="text-sm text-slate-600 mt-1.5">
                {isEditingExisting
                  ? 'Si sales ahora se perderán las modificaciones que realizaste a este registro.'
                  : 'Si sales ahora sin guardar en la base de datos, puedes mantener tus avances como borrador para continuar después o descartarlos por completo.'}
              </p>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-col gap-2">
              {!isEditingExisting && (
                <button
                  type="button"
                  onClick={handleSaveDraftAndExit}
                  className="w-full py-2.5 px-4 rounded-xl text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-colors"
                >
                  Guardar borrador y salir
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDiscardAndExit}
                  className="py-2.5 px-3 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors"
                >
                  Descartar cambios
                </button>
                <button
                  type="button"
                  onClick={handleCancelExit}
                  className="py-2.5 px-3 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors"
                >
                  Seguir editando
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 3: CONFIRMAR LIMPIAR FORMULARIO ================= */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-6">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mb-4">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">
                ¿Limpiar todo el formulario?
              </h3>
              <p className="text-sm text-slate-600 mt-1.5">
                Se borrarán todas las casillas marcadas, comentarios, fotos y el borrador guardado de este formulario.
              </p>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-sm transition-colors"
              >
                Sí, limpiar todo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
