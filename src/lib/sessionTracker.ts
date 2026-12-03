import { supabase } from './supabaseClient';

// Live session tracking for the admin "Logged In Devices" tab.
//
// While a user is signed in, this module keeps ONE row per auth
// session in public.user_sessions: device/browser info, IP-based
// approximate location, and — only after the user accepts the in-app
// security prompt and the browser's own permission dialog — exact GPS
// coordinates. A 45s heartbeat keeps last_seen_at fresh; if the admin
// sets force_logout on the row, this device signs itself out (via a
// realtime subscription, with the heartbeat as fallback).

const HEARTBEAT_MS = 45000;
const PROMPT_DONE_KEY = 'sr_loc_prompt_done';
const FALLBACK_ID_KEY = 'sr_device_session_id';

let activeSessionId: string | null = null;
let heartbeatTimer: any = null;
let realtimeChannel: any = null;
let gpsTick = 0;
let currentRow: any = null;

function decodeSessionId(accessToken: string | undefined): string | null {
  try {
    if (!accessToken) return null;
    const part = accessToken.split('.')[1];
    if (!part) return null;
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
    return json?.session_id || null;
  } catch { return null; }
}

function fallbackSessionId(): string {
  try {
    let id = localStorage.getItem(FALLBACK_ID_KEY);
    if (!id) {
      id = 'dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem(FALLBACK_ID_KEY, id);
    }
    return id;
  } catch {
    return 'dev-ephemeral';
  }
}

async function parseDevice(): Promise<any> {
  const ua = navigator.userAgent || '';
  let browser = 'Browser';
  try {
    const nav: any = navigator as any;
    const brands: string[] = (nav.userAgentData?.brands || []).map((b: any) => b.brand);
    let isBrave = brands.some((b) => /brave/i.test(b));
    if (!isBrave && nav.brave?.isBrave) { try { isBrave = await nav.brave.isBrave(); } catch {} }
    if (isBrave) browser = 'Brave';
    else if (/Edg\//.test(ua)) browser = 'Edge';
    else if (/OPR\/|Opera/.test(ua)) browser = 'Opera';
    else if (/Firefox\//.test(ua)) browser = 'Firefox';
    else if (/Chrome\//.test(ua)) browser = 'Chrome';
    else if (/Safari\//.test(ua)) browser = 'Safari';
  } catch {}

  let os = 'Unknown OS';
  if (/Android/.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Mac OS|Macintosh/.test(ua)) os = 'macOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  let model = '';
  const androidMatch = ua.match(/\((?:Linux; )?Android [^;]+;\s*([^;)]+)\)/);
  if (androidMatch) model = androidMatch[1].replace(/Build\/.*$/, '').trim();
  else if (/iPhone/.test(ua)) model = 'iPhone';
  else if (/iPad/.test(ua)) model = 'iPad';
  try {
    const nav: any = navigator as any;
    if (nav.userAgentData?.getHighEntropyValues) {
      const hv = await nav.userAgentData.getHighEntropyValues(['model']);
      if (hv?.model) model = hv.model;
    }
  } catch {}

  const deviceType = /iPad|Tablet/.test(ua) ? 'Tablet' : (/Mobi|Android|iPhone|iPod/.test(ua) ? 'Mobile' : 'Desktop');
  const deviceLabel = model ? `${model} · ${os}` : (deviceType === 'Desktop' ? `${os} PC` : `${os} device`);
  return { browser, os, device_type: deviceType, device_label: deviceLabel, user_agent: ua };
}

async function fetchIpInfo(): Promise<any> {
  const attempt = async (url: string, pick: (j: any) => any) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) return null;
      return pick(await res.json());
    } catch { return null; } finally { clearTimeout(t); }
  };
  return (
    (await attempt('https://ipapi.co/json/', (j) => j && j.ip ? { ip_address: j.ip, ip_city: j.city || null, ip_country: j.country_name || null, ip_lat: j.latitude ?? null, ip_lng: j.longitude ?? null } : null)) ||
    (await attempt('https://ipwho.is/', (j) => j && j.success !== false && j.ip ? { ip_address: j.ip, ip_city: j.city || null, ip_country: j.country || null, ip_lat: j.latitude ?? null, ip_lng: j.longitude ?? null } : null)) ||
    {}
  );
}

async function updateRow(patch: any): Promise<void> {
  if (!activeSessionId) return;
  try { await supabase.from('user_sessions').update(patch).eq('session_id', activeSessionId); } catch {}
}

async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return null;
    const j = await res.json();
    const parts = [j.locality || j.city, j.principalSubdivision, j.countryName].filter(Boolean);
    return parts.length ? Array.from(new Set(parts)).join(', ') : null;
  } catch { return null; }
}

function captureGps(showBlockedHint: boolean = true): void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    updateRow({ gps_status: 'unsupported' });
    return;
  }
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const area = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
      updateRow({
        gps_lat: pos.coords.latitude,
        gps_lng: pos.coords.longitude,
        gps_accuracy: pos.coords.accuracy ?? null,
        gps_status: 'granted',
        ...(area ? { gps_area: area } : {})
      });
    },
    (err) => {
      updateRow({ gps_status: 'denied' });
      // PERMISSION_DENIED (code 1): the browser has location blocked
      // for this site. No website can override that — show the user
      // the unblock instructions instead of failing silently.
      if (err && err.code === 1 && showBlockedHint) window.dispatchEvent(new CustomEvent('sr:location-blocked'));
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
  );
}

// Called by the security-prompt modal. 'allow' triggers the browser's
// own permission dialog via getCurrentPosition; 'skip' just records
// that we asked, so the user is not nagged on every login.
export function resolveLocationPrompt(choice: 'allow' | 'skip'): void {
  try { localStorage.setItem(PROMPT_DONE_KEY, '1'); } catch {}
  if (choice === 'allow') captureGps();
  else updateRow({ gps_status: 'dismissed' });
}

async function heartbeat(): Promise<void> {
  if (!activeSessionId) return;
  gpsTick++;
  try {
    const { data } = await supabase
      .from('user_sessions')
      .select('force_logout, gps_status')
      .eq('session_id', activeSessionId)
      .maybeSingle();
    if (data?.force_logout) {
      window.dispatchEvent(new CustomEvent('sr:force-logout'));
      return;
    }
    await updateRow({ last_seen_at: new Date().toISOString() });
    // Refresh GPS roughly every 5 minutes while it is granted.
    if (data?.gps_status === 'granted' && gpsTick % 7 === 0) captureGps();
  } catch {}
}

export async function startSessionTracking(profile: any, session: any): Promise<void> {
  try {
    if (!profile?.id || typeof window === 'undefined') return;
    const sid = decodeSessionId(session?.access_token) || fallbackSessionId();
    if (activeSessionId === sid) return; // already tracking this session
    await stopSessionTracking(false);
    activeSessionId = sid;
    gpsTick = 0;

    const device = await parseDevice();
    const ip = await fetchIpInfo();
    const now = new Date().toISOString();

    const { data: existing } = await supabase
      .from('user_sessions')
      .select('id, gps_status, login_at')
      .eq('session_id', sid)
      .maybeSingle();

    if (existing) {
      currentRow = existing;
      await updateRow({ last_seen_at: now, ended_at: null, user_email: profile.email || null, user_name: profile.name || null, ...device, ...ip });
    } else {
      const { data } = await supabase.from('user_sessions').insert({
        session_id: sid,
        user_id: profile.id,
        user_email: profile.email || null,
        user_name: profile.name || null,
        gps_status: 'pending',
        login_at: now,
        last_seen_at: now,
        ...device,
        ...ip
      }).select('id, gps_status').single();
      currentRow = data || { gps_status: 'pending' };
    }

    // Instant force-logout delivery (heartbeat below is the fallback).
    try {
      realtimeChannel = supabase
        .channel(`user-session-${sid}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'user_sessions', filter: `session_id=eq.${sid}` }, (payload: any) => {
          if (payload.new?.force_logout) window.dispatchEvent(new CustomEvent('sr:force-logout'));
        })
        .subscribe();
    } catch {}

    heartbeatTimer = setInterval(heartbeat, HEARTBEAT_MS);

    // Location: if already granted before, refresh silently. Otherwise
    // ask ONCE per device through the in-app security prompt (which
    // then triggers the browser's own permission dialog on Allow).
    const status = currentRow?.gps_status || 'pending';
    if (status === 'granted') {
      captureGps();
    } else if (status === 'denied') {
      // The user may have unblocked location in the browser settings
      // since (the blocked-help card tells them to reload) — retry
      // quietly; if it is still blocked this fails silently.
      captureGps(false);
    } else if (status === 'pending') {
      let asked = false;
      try { asked = localStorage.getItem(PROMPT_DONE_KEY) === '1'; } catch {}
      if (!asked) {
        // Small delay so the prompt lands after the dashboard settles.
        setTimeout(() => { window.dispatchEvent(new CustomEvent('sr:location-prompt')); }, 2500);
      }
    }
  } catch {}
}

export async function stopSessionTracking(markEnded: boolean = true): Promise<void> {
  if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
  if (realtimeChannel) { try { supabase.removeChannel(realtimeChannel); } catch {} realtimeChannel = null; }
  const sid = activeSessionId;
  activeSessionId = null;
  currentRow = null;
  if (markEnded && sid) {
    // Keep the row as history for the admin Logged Out Users list —
    // just stamp when this session ended.
    const now = new Date().toISOString();
    try { await supabase.from('user_sessions').update({ ended_at: now, last_seen_at: now }).eq('session_id', sid); } catch {}
  }
}
