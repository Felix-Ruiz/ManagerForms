import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  ArrowRight,
  Layers,
  Smartphone,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  FileClock,
} from 'lucide-react';
import {
  getForms,
  saveForm,
  deleteForm,
  getSubmissions,
  saveSubmission,
  deleteSubmission,
} from './lib/storage';
import { exportToPDF } from './lib/exporters';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import FormFiller, { getDraftKey } from './components/FormFiller';
import AdminPanel from './components/AdminPanel';
import AdminLogin from './components/AdminLogin';

export default function App() {
  const [view, setView] = useState('home'); // 'home' | 'fill' | 'admin'
  const [forms, setForms] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [activeForm, setActiveForm] = useState(null);
  const [editingSubmission, setEditingSubmission] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState('');
  const [adminUser, setAdminUser] = useState(null);
  const [pendingNav, setPendingNav] = useState(null);

  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setAdminUser(data?.session?.user || null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setAdminUser(session?.user || null);
    });

    return () => {
      listener?.subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    async function loadInitial() {
      setLoading(true);
      const [formsRes, subsRes] = await Promise.all([getForms(), getSubmissions()]);
      setForms(formsRes.data);
      setSubmissions(subsRes.data);
      if (formsRes.error || subsRes.error) {
        setSyncError(formsRes.error || subsRes.error);
      }
      setLoading(false);
    }
    loadInitial();
  }, []);

  const handleInstallPWA = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setAdminUser(null);
    setEditingSubmission(null);
    setView('home');
  };

  const handleSaveForm = async (form) => {
    const res = await saveForm(form);
    if (res.error) setSyncError(`Error al guardar formulario en la base de datos: ${res.error}`);
    else setSyncError('');
    const refreshed = await getForms();
    setForms(refreshed.data);
  };

  const handleDeleteForm = async (formId) => {
    const res = await deleteForm(formId);
    if (res.error) setSyncError(`Error al eliminar formulario en la base de datos: ${res.error}`);
    const refreshed = await getForms();
    setForms(refreshed.data);
  };

  const handleSaveSubmission = async (submission, isUpdate = false) => {
    const res = await saveSubmission(submission, isUpdate);
    if (res.error) setSyncError(`Error al guardar respuesta en la base de datos: ${res.error}`);
    else setSyncError('');
    const refreshed = await getSubmissions();
    setSubmissions(refreshed.data);
  };

  const handleDeleteSubmission = async (submissionId) => {
    const res = await deleteSubmission(submissionId);
    if (res.error) setSyncError(`Error al eliminar respuesta en la base de datos: ${res.error}`);
    const refreshed = await getSubmissions();
    setSubmissions(refreshed.data);
  };

  const handleDirectPdfDownload = async (submission) => {
    if (!submission) return;
    try {
      await exportToPDF(submission);
    } catch (err) {
      console.error('Error al descargar PDF:', err);
    }
  };

  const openFormToFill = (form) => {
    setEditingSubmission(null);
    setActiveForm(form);
    setView('fill');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openSubmissionToEdit = (submission) => {
    const matchingTemplate =
      forms.find((f) => f.id === submission.form_id) || submission.form_snapshot;
    setEditingSubmission(submission);
    setActiveForm(matchingTemplate);
    setView('fill');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const requestViewChange = (targetView) => {
    if (view === 'fill' && activeForm) {
      setPendingNav(targetView);
    } else {
      setEditingSubmission(null);
      setView(targetView);
    }
  };

  const hasSavedDraft = (formId) => {
    try {
      return Boolean(localStorage.getItem(getDraftKey(formId)));
    } catch {
      return false;
    }
  };

  const isDbConnected = isSupabaseConfigured && !syncError;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Navegación principal */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-lg border-b border-slate-200/80 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Marca con ícono personalizado */}
          <button
            type="button"
            onClick={() => requestViewChange('home')}
            className="flex items-center gap-2.5 text-left group"
          >
            <img
              src="/icon.svg"
              alt="ManagerForms"
              className="w-9 h-9 rounded-xl shadow-md shadow-indigo-600/20 group-hover:scale-105 transition-transform"
            />
            <span className="text-base font-extrabold tracking-tight text-slate-900 leading-none">
              ManagerForms
            </span>
          </button>

          {/* Controles derechos */}
          <div className="flex items-center gap-2">
            {/* Indicador discreto de conexión a BD */}
            <span
              className="inline-flex items-center justify-center p-1.5"
              title={
                isDbConnected
                  ? 'Conectado a la base de datos'
                  : syncError || 'Sin conexión a la base de datos'
              }
              aria-label={
                isDbConnected
                  ? 'Conectado a la base de datos'
                  : 'Sin conexión a la base de datos'
              }
            >
              <span className="relative flex h-2.5 w-2.5">
                {isDbConnected && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                    isDbConnected ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
                />
              </span>
            </span>

            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallPWA}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors"
              >
                <Smartphone className="w-4 h-4" />
                <span className="hidden sm:inline">Instalar App</span>
              </button>
            )}

            <nav className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => requestViewChange('home')}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                  view === 'home' || (view === 'fill' && !editingSubmission)
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Formularios
              </button>
              <button
                type="button"
                onClick={() => requestViewChange('admin')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                  view === 'admin' || (view === 'fill' && Boolean(editingSubmission))
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                Admin
              </button>
            </nav>
          </div>
        </div>
      </header>

      {/* Banner de alerta si la base de datos devuelve error */}
      {syncError && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 no-print">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs font-semibold text-amber-800">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
              Aviso de sincronización: {syncError}
            </span>
            <button
              type="button"
              onClick={() => setSyncError('')}
              className="underline hover:text-amber-950 shrink-0"
            >
              Ocultar
            </button>
          </div>
        </div>
      )}

      {/* Contenido principal */}
      <main className="flex-1 px-4 sm:px-6 py-8">
        {loading ? (
          <div className="max-w-5xl mx-auto py-20 text-center text-slate-400 text-sm font-medium">
            Cargando ManagerForms...
          </div>
        ) : view === 'home' ? (
          <div className="max-w-6xl mx-auto space-y-8">
            <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-7 sm:p-10 text-white shadow-xl shadow-slate-300/40 relative overflow-hidden">
              <div className="relative z-10 max-w-2xl">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/10 text-indigo-200 border border-white/15 mb-4">
                  <Sparkles className="w-3.5 h-3.5" />
                  Formularios disponibles para diligenciar
                </span>
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                  Selecciona un formulario para comenzar
                </h1>
                <p className="text-sm sm:text-base text-slate-300 mt-2">
                  Completa inspecciones desde cualquier dispositivo, registra observaciones y descarga reportes al instante.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {forms.map((form) => {
                const totalQuestions = (form.sections || []).reduce(
                  (acc, s) => acc + (s.items?.length || 0),
                  0
                );
                const countSubs = submissions.filter((s) => s.form_id === form.id).length;
                const draftExists = hasSavedDraft(form.id);

                return (
                  <button
                    key={form.id}
                    type="button"
                    onClick={() => openFormToFill(form)}
                    className="group text-left bg-white rounded-3xl border border-slate-200/90 p-6 shadow-sm hover:shadow-xl hover:shadow-indigo-900/5 hover:border-indigo-300 transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-4">
                        <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700">
                          {form.category || 'Operaciones'}
                        </span>
                        <div className="flex items-center gap-2">
                          {draftExists && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 text-[#D9531E] border border-orange-200">
                              <FileClock className="w-3 h-3" />
                              Borrador
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                            {countSubs} reg.
                          </span>
                        </div>
                      </div>

                      <h2 className="text-lg font-extrabold text-slate-900 group-hover:text-indigo-700 transition-colors leading-snug">
                        {form.title}
                      </h2>
                      {form.subtitle && (
                        <p className="text-xs font-bold text-[#D9531E] uppercase tracking-wide mt-1">
                          {form.subtitle}
                        </p>
                      )}
                      {form.description && (
                        <p className="text-sm text-slate-500 mt-2.5 line-clamp-2">
                          {form.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                        <Layers className="w-3.5 h-3.5 text-slate-400" />
                        {form.sections?.length || 0} secciones · {totalQuestions} ítems
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-indigo-600 group-hover:translate-x-1 transition-transform">
                        {draftExists ? 'Continuar' : 'Diligenciar'}
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : view === 'fill' && activeForm ? (
          <FormFiller
            key={editingSubmission ? `edit-${editingSubmission.id}` : `new-${activeForm.id}`}
            form={activeForm}
            editingSubmission={editingSubmission}
            onBack={() => {
              const wasEditing = Boolean(editingSubmission);
              setEditingSubmission(null);
              setView(wasEditing ? 'admin' : 'home');
            }}
            onSaveSubmission={handleSaveSubmission}
            onOpenDownload={handleDirectPdfDownload}
            pendingNav={pendingNav}
            onCompleteNav={() => {
              const target = pendingNav || 'home';
              setPendingNav(null);
              setEditingSubmission(null);
              setView(target);
            }}
            onCancelNav={() => setPendingNav(null)}
          />
        ) : adminUser ? (
          <AdminPanel
            forms={forms}
            submissions={submissions}
            adminUser={adminUser}
            onLogout={handleLogout}
            onSaveForm={handleSaveForm}
            onDeleteForm={handleDeleteForm}
            onDeleteSubmission={handleDeleteSubmission}
            onEditSubmission={openSubmissionToEdit}
            onOpenDownload={handleDirectPdfDownload}
          />
        ) : (
          <AdminLogin onSuccess={(user) => setAdminUser(user)} />
        )}
      </main>
    </div>
  );
}
