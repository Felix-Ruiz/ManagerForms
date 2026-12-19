import { createClient } from '@supabase/supabase-js';

const extractCleanUrl = (value) => {
  const cleaned = (value || '').trim().replace(/^["']|["']$/g, '');
  const match = cleaned.match(/https?:\/\/[^\s\]\)"']+/);
  return match ? match[0].replace(/\/rest\/v1\/?$/, '') : cleaned;
};

const rawUrl = extractCleanUrl(import.meta.env.VITE_SUPABASE_URL);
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
