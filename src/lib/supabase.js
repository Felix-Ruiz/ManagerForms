import { createClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/^["']|["']$/g, '');
const rawKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim().replace(/^["']|["']$/g, '');

const isValidHttpUrl = (value) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export const isSupabaseConfigured = Boolean(
  rawUrl &&
    rawKey &&
    isValidHttpUrl(rawUrl) &&
    !rawUrl.includes('tu-proyecto') &&
    !rawKey.includes('tu-clave')
);

// Diagnóstico seguro en consola (no expone la llave completa)
console.info('[ManagerForms DB Check]', {
  hasUrl: Boolean(rawUrl),
  urlValid: isValidHttpUrl(rawUrl),
  urlPreview: rawUrl ? `${rawUrl.slice(0, 28)}...` : '(vacía)',
  hasKey: Boolean(rawKey),
  keyLength: rawKey.length,
  isSupabaseConfigured,
});

let supabaseClient = null;
if (isSupabaseConfigured) {
  try {
    supabaseClient = createClient(rawUrl, rawKey);
  } catch (err) {
    console.error('Error inicializando cliente de Supabase:', err);
    supabaseClient = null;
  }
}

export const supabase = supabaseClient;
