import { supabase, isSupabaseConfigured } from './supabase';
import { DEFAULT_IHG_FORM } from '../data/defaultForms';

const FORMS_KEY = 'managerforms_templates_v1';
const SUBMISSIONS_KEY = 'managerforms_submissions_v1';

const readLocal = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const writeLocal = (key, data) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (err) {
    console.error('Error guardando en localStorage:', err);
  }
};

// ---------------- FORMULARIOS ----------------

export async function getForms() {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('forms')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Error leyendo tabla forms en Supabase:', error.message);
      const localForms = readLocal(FORMS_KEY, [DEFAULT_IHG_FORM]);
      return { data: localForms.length ? localForms : [DEFAULT_IHG_FORM], error: error.message };
    }

    if (data && data.length > 0) {
      writeLocal(FORMS_KEY, data);
      return { data, error: null };
    }

    writeLocal(FORMS_KEY, [DEFAULT_IHG_FORM]);
    return { data: [DEFAULT_IHG_FORM], error: null };
  }

  const localForms = readLocal(FORMS_KEY, null);
  if (!localForms || localForms.length === 0) {
    const initial = [DEFAULT_IHG_FORM];
    writeLocal(FORMS_KEY, initial);
    return { data: initial, error: null };
  }
  return { data: localForms, error: null };
}

export async function saveForm(form) {
  const payload = {
    ...form,
    updated_at: new Date().toISOString(),
    created_at: form.created_at || new Date().toISOString(),
  };

  let dbError = null;
  if (isSupabaseConfigured) {
    const { error } = await supabase.from('forms').upsert(payload, { onConflict: 'id' });
    if (error) {
      console.error('Error guardando formulario en Supabase:', error.message);
      dbError = error.message;
    }
  }

  const current = readLocal(FORMS_KEY, [DEFAULT_IHG_FORM]);
  const exists = current.some((f) => f.id === payload.id);
  const updated = exists
    ? current.map((f) => (f.id === payload.id ? payload : f))
    : [...current, payload];

  writeLocal(FORMS_KEY, updated);
  return { data: payload, error: dbError };
}

export async function deleteForm(formId) {
  let dbError = null;
  if (isSupabaseConfigured) {
    const { error } = await supabase.from('forms').delete().eq('id', formId);
    if (error) {
      console.error('Error eliminando formulario en Supabase:', error.message);
      dbError = error.message;
    }
  }

  const current = readLocal(FORMS_KEY, []);
  const updated = current.filter((f) => f.id !== formId);
  writeLocal(FORMS_KEY, updated);
  return { error: dbError };
}

// ---------------- RESPUESTAS / HISTORIAL ----------------

export async function getSubmissions() {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('submissions')
      .select('*')
      .order('submitted_at', { ascending: false });

    if (error) {
      console.error('Error leyendo tabla submissions en Supabase:', error.message);
      return { data: readLocal(SUBMISSIONS_KEY, []), error: error.message };
    }

    if (data) {
      writeLocal(SUBMISSIONS_KEY, data);
      return { data, error: null };
    }
  }

  return { data: readLocal(SUBMISSIONS_KEY, []), error: null };
}

export async function saveSubmission(submission, isUpdate = false) {
  const payload = {
    ...submission,
    submitted_at: submission.submitted_at || new Date().toISOString(),
  };

  let dbError = null;
  if (isSupabaseConfigured) {
    const query = isUpdate
      ? supabase.from('submissions').update(payload).eq('id', payload.id)
      : supabase.from('submissions').insert(payload);

    const { error } = await query;
    if (error) {
      console.error('Error guardando respuesta en Supabase:', error.message);
      dbError = error.message;
    }
  }

  const current = readLocal(SUBMISSIONS_KEY, []);
  const exists = current.some((s) => s.id === payload.id);
  const updated = exists
    ? current.map((s) => (s.id === payload.id ? payload : s))
    : [payload, ...current];

  writeLocal(SUBMISSIONS_KEY, updated);
  return { data: payload, error: dbError };
}

export async function deleteSubmission(submissionId) {
  let dbError = null;
  if (isSupabaseConfigured) {
    const { error } = await supabase.from('submissions').delete().eq('id', submissionId);
    if (error) {
      console.error('Error eliminando respuesta en Supabase:', error.message);
      dbError = error.message;
    }
  }

  const current = readLocal(SUBMISSIONS_KEY, []);
  const updated = current.filter((s) => s.id !== submissionId);
  writeLocal(SUBMISSIONS_KEY, updated);
  return { error: dbError };
}

// ---------------- BACKUP DESCARGABLE ----------------

export function downloadFullBackupJSON(forms, submissions) {
  const backupData = {
    app: 'ManagerForms',
    exported_at: new Date().toISOString(),
    total_forms: forms.length,
    total_submissions: submissions.length,
    forms,
    submissions,
  };

  const blob = new Blob([JSON.stringify(backupData, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `managerforms_backup_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
