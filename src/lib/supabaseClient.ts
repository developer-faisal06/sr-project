import { createClient } from '@supabase/supabase-js';

// No hardcoded fallback project: if the env vars are missing the app must
// fail loudly instead of silently talking to a baked-in Supabase project
// (which can differ from the project the server routes use, breaking
// login/password-reset in ways that look like random auth failures).
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set (see .env.example).');
}

// --- Resilient auth storage -------------------------------------------------
// Default Supabase storage is localStorage alone. Some browsers — Brave
// with Shields up is the reported case — evict, partition or session-limit
// localStorage far more aggressively than Chrome, so the saved session
// silently vanishes and the user is "logged out" even though nothing
// expired. This adapter keeps three layers for the auth keys (sb-*):
//   1. localStorage (primary, same as before)
//   2. a first-party cookie mirror (chunked, JSON-validated on restore)
//   3. an in-memory map (last resort, page lifetime)
// Every access is try/caught: a storage API that throws (strict privacy
// modes can do that) must never crash or kill a session.
const memoryStore = new Map<string, string>();
const CHUNK_SIZE = 3000;
const MAX_CHUNKS = 8;

function lsGet(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function lsSet(key: string, value: string): void {
  try { window.localStorage.setItem(key, value); } catch {}
}
function lsRemove(key: string): void {
  try { window.localStorage.removeItem(key); } catch {}
}

function cookieAttrs(): string {
  const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  return `; path=/; max-age=${60 * 60 * 24 * 400}; SameSite=Lax${secure}`;
}
function cookieWrite(key: string, value: string): void {
  try {
    const encoded = encodeURIComponent(value);
    const parts: string[] = [];
    for (let i = 0; i < encoded.length; i += CHUNK_SIZE) parts.push(encoded.slice(i, i + CHUNK_SIZE));
    if (parts.length > MAX_CHUNKS) return; // too large to mirror — localStorage still holds it
    cookieClear(key);
    parts.forEach((part, i) => { document.cookie = `${key}.${i}=${part}${cookieAttrs()}`; });
    document.cookie = `${key}.n=${parts.length}${cookieAttrs()}`;
  } catch {}
}
function cookieRead(key: string): string | null {
  try {
    const map = new Map<string, string>();
    (document.cookie ? document.cookie.split('; ') : []).forEach((pair) => {
      const idx = pair.indexOf('=');
      if (idx > 0) map.set(pair.slice(0, idx), pair.slice(idx + 1));
    });
    const n = Number(map.get(`${key}.n`) || 0);
    if (!n || n > MAX_CHUNKS) return null;
    let joined = '';
    for (let i = 0; i < n; i++) {
      const part = map.get(`${key}.${i}`);
      if (part == null) return null;
      joined += part;
    }
    const value = decodeURIComponent(joined);
    JSON.parse(value); // a truncated/corrupt mirror must never be used
    return value;
  } catch { return null; }
}
function cookieClear(key: string): void {
  try {
    for (let i = 0; i < MAX_CHUNKS; i++) document.cookie = `${key}.${i}=; path=/; max-age=0`;
    document.cookie = `${key}.n=; path=/; max-age=0`;
  } catch {}
}

const resilientStorage = {
  getItem: (key: string): string | null => {
    if (typeof window === 'undefined') return null;
    const local = lsGet(key);
    if (local != null) return local;
    if (key.startsWith('sb-')) {
      const mirrored = cookieRead(key);
      if (mirrored != null) {
        lsSet(key, mirrored); // heal localStorage so later reads are direct
        return mirrored;
      }
    }
    return memoryStore.get(key) ?? null;
  },
  setItem: (key: string, value: string): void => {
    if (typeof window === 'undefined') return;
    memoryStore.set(key, value);
    lsSet(key, value);
    if (key.startsWith('sb-')) cookieWrite(key, value);
  },
  removeItem: (key: string): void => {
    if (typeof window === 'undefined') return;
    memoryStore.delete(key);
    lsRemove(key);
    if (key.startsWith('sb-')) cookieClear(key);
  }
};

// Remove every stored auth artifact (localStorage keys AND their cookie
// mirrors). Manual sweeps that only clear localStorage would let the
// cookie mirror resurrect a session that was meant to be purged.
export function clearAuthStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('sb-')) keys.push(k);
    }
    keys.forEach((k) => resilientStorage.removeItem(k));
  } catch {}
  try {
    const bases = new Set<string>();
    (document.cookie ? document.cookie.split('; ') : []).forEach((pair) => {
      const name = pair.split('=')[0];
      if (name && name.startsWith('sb-')) bases.add(name.replace(/\.(n|\d+)$/, ''));
    });
    bases.forEach((b) => cookieClear(b));
  } catch {}
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: resilientStorage
  }
});

export async function getCurrentUser() {
  try {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return null;
    return user;
  } catch (err) {
    console.error('Error fetching user:', err);
    return null;
  }
}
