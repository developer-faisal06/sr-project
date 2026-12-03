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
  if (!pushSupported() || !user?.id) return;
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
