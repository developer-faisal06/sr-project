import { supabase } from './supabaseClient';

// Browser Web Push (native Push API + VAPID, `web-push` on the
// server) — app-like notifications that arrive even when the site is
// closed. No third-party push service and no cost.
//
// Flow: after login this module registers /sw.js. If the user has not
// decided yet and the browser permission is still "default", it asks
// the PushNotificationPrompt card to show (one-time, dismissal is
// persisted). On Enable it requests the browser permission, subscribes
// via pushManager and stores the subscription in
// public.push_subscriptions tied to the user's profile id. On later
// logins an existing subscription is re-synced (endpoints rotate), and
// on logout the subscription row for this browser is removed.

const PROMPT_DONE_KEY = 'sr_push_prompt_done';
const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';

let currentProfileId: string | null = null;
let promptResolver: ((choice: 'enable' | 'skip') => void) | null = null;

export function pushSupported(): boolean {
  return typeof window !== 'undefined'
    && 'serviceWorker' in navigator
    && 'PushManager' in window
    && 'Notification' in window
    && !!VAPID_PUBLIC_KEY;
}

// iOS Safari only delivers Web Push when the site is installed to the
// Home Screen (Apple's rule, iOS 16.4+). In a plain Safari tab the
// Push API does not exist, so an Enable button there would be dead —
// detect that case and show Add-to-Home-Screen instructions instead.
export function isIosNeedingInstall(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iphone|ipad|ipod/i.test(ua)
    || (navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1);
  if (!isIos) return false;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches
    || (navigator as any).standalone === true;
  return !standalone;
}

export type PushUiState = 'unsupported' | 'ios-install' | 'on' | 'off' | 'blocked';

// Current push state for THIS browser/device, for the manual control
// in the Notifications tab.
export async function getPushUiState(): Promise<PushUiState> {
  if (typeof window === 'undefined') return 'unsupported';
  if (isIosNeedingInstall()) return 'ios-install';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted') return 'off';
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    const sub = await reg?.pushManager.getSubscription();
    return sub ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

// Manual enable from the Notifications tab (works any time, including
// after the one-time prompt card was dismissed with Not Now).
export async function enablePushNow(profileId: string): Promise<PushUiState> {
  if (!profileId) return getPushUiState();
  currentProfileId = profileId;
  if (isIosNeedingInstall()) return 'ios-install';
  if (!pushSupported()) return 'unsupported';
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'denied') return 'blocked';
    if (permission !== 'granted') return 'off';
    // Permission granted but subscription missing (SW cleared, new
    // device, rotated endpoint) — subscribeAndSave creates it fresh.
    const ok = await subscribeAndSave(profileId);
    return ok ? 'on' : 'off';
  } catch {
    return getPushUiState();
  }
}

// Manual turn-off from the Notifications tab.
export async function disablePushNow(): Promise<PushUiState> {
  await stopPushSync();
  return getPushUiState();
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

async function saveSubscription(profileId: string, sub: PushSubscription) {
  const json: any = sub.toJSON();
  if (!json?.endpoint || !json?.keys?.p256dh || !json?.keys?.auth) return;
  await supabase.from('push_subscriptions').upsert({
    user_id: profileId,
    endpoint: json.endpoint,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
    user_agent: navigator.userAgent || '',
    last_seen_at: new Date().toISOString()
  }, { onConflict: 'endpoint' });
}

async function subscribeAndSave(profileId: string): Promise<boolean> {
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource
      });
    }
    await saveSubscription(profileId, sub);
    return true;
  } catch {
    return false;
  }
}

// Called by PushNotificationPrompt when the user taps a button.
export function resolvePushPrompt(choice: 'enable' | 'skip') {
  try { localStorage.setItem(PROMPT_DONE_KEY, '1'); } catch {}
  if (promptResolver) {
    const resolve = promptResolver;
    promptResolver = null;
    resolve(choice);
  }
}

// Starts after a successful login (guests are never prompted).
export async function startPushSync(user: any) {
  if (!user?.id) return;
  // iOS in a plain Safari tab: push cannot work until the site is on
  // the Home Screen — show the install-instructions card once instead
  // of silently doing nothing.
  if (isIosNeedingInstall()) {
    let doneIos = false;
    try { doneIos = !!localStorage.getItem(PROMPT_DONE_KEY); } catch {}
    if (doneIos) return;
    await new Promise<'enable' | 'skip'>((resolve) => {
      promptResolver = resolve;
      window.dispatchEvent(new Event('sr:push-prompt'));
      setTimeout(() => { if (promptResolver) { promptResolver = null; resolve('skip'); } }, 10 * 60 * 1000);
    });
    return;
  }
  if (!pushSupported()) return;
  currentProfileId = user.id;
  try {
    await navigator.serviceWorker.register('/sw.js');
  } catch { return; }

  if (Notification.permission === 'granted') {
    // Re-sync on every login: the endpoint may have rotated.
    await subscribeAndSave(user.id);
    return;
  }
  if (Notification.permission === 'denied') return;

  let done = false;
  try { done = !!localStorage.getItem(PROMPT_DONE_KEY); } catch {}
  if (done) return;

  // One-time in-app card; the browser's own permission dialog is the
  // final consent step after the user taps Enable.
  const choice = await new Promise<'enable' | 'skip'>((resolve) => {
    promptResolver = resolve;
    window.dispatchEvent(new Event('sr:push-prompt'));
    // Safety: never leave the promise hanging if the card unmounted.
    setTimeout(() => { if (promptResolver) { promptResolver = null; resolve('skip'); } }, 10 * 60 * 1000);
  });
  if (choice !== 'enable') return;
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') await subscribeAndSave(user.id);
  } catch {}
}

// Removes this browser's subscription (row + browser subscription).
// Call BEFORE sign-out, while the auth token is still valid for RLS.
export async function stopPushSync() {
  const profileId = currentProfileId;
  currentProfileId = null;
  if (!pushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      if (profileId) {
        await supabase.from('push_subscriptions').delete()
          .eq('user_id', profileId).eq('endpoint', sub.endpoint);
      }
      await sub.unsubscribe().catch(() => {});
    }
  } catch {}
}
