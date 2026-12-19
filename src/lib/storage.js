import { supabase, isSupabaseConfigured } from './supabase';
import { DEFAULT_IHG_FORM } from '../data/defaultForms';

const FORMS_KEY = 'managerforms_templates_v1';
const SUBMISSIONS_KEY = 'managerforms_submissions_v1';

// Utilidades locales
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

    if (!error && data) {
      if (data.length === 0) {
        await saveForm(DEFAULT_IHG_FORM);
        return [DEFAULT_IHG_FORM];
      }
      writeLocal(FORMS_KEY, data);
      return data;
    }
    console.warn('Error leyendo Supabase, usando respaldo local:', error);
  }

  const localForms = readLocal(FORMS_KEY, null);
  if (!localForms || localForms.length === 0) {
    const initial = [DEFAULT_IHG_FORM];
    writeLocal(FORMS_KEY, initial);
    return initial;
  }
  return localForms;
}

export async function saveForm(form) {
  const payload = {
    ...form,
    updated_at: new Date().toISOString(),
    created_at: form.created_at || new Date().toISOString(),
  };

  if (isSupabaseConfigured) {
    const { error } = await supabase.from('forms').upsert(payload, { onConflict: 'id' });
    if (error) {
      console.error('Error guardando formulario en Supabase:', error);
    }
  }

  const current = readLocal(FORMS_KEY, [DEFAULT_IHG_FORM]);
  const exists = current.some((f) => f.id === payload.id);
  const updated = exists
    ? current.map((f) => (f.id === payload.id ? payload : f))
    : [...current, payload];

  writeLocal(FORMS_KEY, updated);
  return payload;
}

export async function deleteForm(formId) {
  if (isSupabaseConfigured) {
    const { error } = await supabase.from('forms').delete().eq('id', formId);
    if (error) {
      console.error('Error eliminando formulario en Supabase:', error);
    }
  }

  const current = readLocal(FORMS_KEY, []);
  const updated = current.filter((f) => f.id !== formId);
  writeLocal(FORMS_KEY, updated);
}

// ---------------- RESPUESTAS / HISTORIAL ----------------

export async function getSubmissions() {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('submissions')
      .select('*')
      .order('submitted_at', { ascending: false });

    if (!error && data) {
      writeLocal(SUBMISSIONS_KEY, data);
      return data;
    }
    console.warn('Error leyendo historial de Supabase, usando respaldo local:', error);
  }

  return readLocal(SUBMISSIONS_KEY, []);
}

export async function saveSubmission(submission) {
  const payload = {
    ...submission,
    submitted_at: submission.submitted_at || new Date().toISOString(),
  };

  if (isSupabaseConfigured) {
    const { error } = await supabase.from('submissions').insert(payload);
    if (error) {
      console.error('Error guardando respuesta en Supabase:', error);
    }
  }

  const current = readLocal(SUBMISSIONS_KEY, []);
  const updated = [payload, ...current];
  writeLocal(SUBMISSIONS_KEY, updated);
  return payload;
}

export async function deleteSubmission(submissionId) {
  if (isSupabaseConfigured) {
    const { error } = await supabase.from('submissions').delete().eq('id', submissionId);
    if (error) {
      console.error('Error eliminando respuesta en Supabase:', error);
    }
  }

  const current = readLocal(SUBMISSIONS_KEY, []);
  const updated = current.filter((s) => s.id !== submissionId);
  writeLocal(SUBMISSIONS_KEY, updated);
}
