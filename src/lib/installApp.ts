// PWA install flow.
//
// Chrome/Edge fire `beforeinstallprompt` when the site is installable;
// we capture it here (module scope, registered on first import) so any
// "Install App" menu item can trigger the native install dialog later —
// the event is single-use and cannot be re-created on demand.
//
// UX contract (Noman's spec): once the native install is accepted, an
// "Installing…" overlay stays on screen and closes ONLY when the
// install has actually finished (the `appinstalled` event) — never
// before. If the browser offers no prompt (iOS Safari, Firefox), an
// instructions modal opens instead via `sr:install-help`.

import { useEffect, useState } from 'react';

let deferredPrompt: any = null;

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: any) => {
    e.preventDefault();
    deferredPrompt = e;
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    window.dispatchEvent(new CustomEvent('sr:app-installed'));
  });
}

// Is the app already installed on this device? True when we KNOW it
// is: either the visitor is running inside the installed app
// (standalone display mode), or Chrome's getInstalledRelatedApps
// finds it (the manifest carries a `related_applications` webapp
// entry pointing at itself for exactly this check). iOS Safari has
// no detection API — there only the standalone case is knowable.
export async function detectAppInstalled(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (isRunningAsInstalledApp()) return true;
  try {
    const nav: any = window.navigator as any;
    if (typeof nav?.getInstalledRelatedApps === 'function') {
      const related = await nav.getInstalledRelatedApps();
      if (Array.isArray(related) && related.length > 0) return true;
    }
  } catch {
    /* API unavailable — treat as not installed */
  }
  return false;
}

// React hook for menus: false = show "Install App", true = hide it.
// Re-checks whenever an install completes in this session.
export function useAppInstalled(): boolean {
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    let alive = true;
    const check = async () => {
      const v = await detectAppInstalled();
      if (alive) setInstalled(v);
    };
    check();
    const onInstalled = () => { if (alive) setInstalled(true); };
    window.addEventListener('sr:app-installed', onInstalled);
    return () => {
      alive = false;
      window.removeEventListener('sr:app-installed', onInstalled);
    };
  }, []);
  return installed;
}

export function isRunningAsInstalledApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    (window.navigator as any)?.standalone === true
  );
}

export function hasNativeInstallPrompt(): boolean {
  return !!deferredPrompt;
}

function progress(state: string) {
  window.dispatchEvent(new CustomEvent('sr:install-progress', { detail: { state } }));
}

// Which browser family is this? Brave hides its name from the user
// agent (privacy), so it is detected through navigator.brave — the
// sync guess comes first, the async Brave check refines it. The
// install steps differ per browser, and Brave has an extra gotcha:
// its Shields can block the service worker an install depends on.
export type BrowserKind = 'ios' | 'brave' | 'firefox' | 'samsung' | 'edge' | 'android' | 'desktop';

export function guessBrowserKind(): BrowserKind {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && 'ontouchend' in document)) return 'ios';
  if (/firefox/i.test(ua)) return 'firefox';
  if (/samsungbrowser/i.test(ua)) return 'samsung';
  if (/edg/i.test(ua)) return 'edge';
  if (/android/i.test(ua)) return 'android';
  return 'desktop';
}

let braveCache: boolean | null = null;
export async function refineBrowserKind(kind: BrowserKind): Promise<BrowserKind> {
  try {
    const nav: any = window.navigator as any;
    if (nav?.brave) {
      if (braveCache === null) braveCache = !!(await nav.brave.isBrave());
      if (braveCache) return 'brave';
    }
  } catch {
    /* not Brave / API unavailable */
  }
  return kind;
}

export async function promptInstall(): Promise<void> {
  if (isRunningAsInstalledApp()) {
    window.dispatchEvent(new CustomEvent('sr:install-help', { detail: { reason: 'already-installed' } }));
    return;
  }
  if (!deferredPrompt) {
    // No programmatic prompt in this browser (Brave with Shields up,
    // Firefox, iOS…): the instructions modal opens, and the progress
    // watcher keeps an eye out — if the visitor completes the install
    // from the browser menu, the success state still shows and the
    // popups close by themselves.
    progress('manual-watch');
    window.dispatchEvent(new CustomEvent('sr:install-help', { detail: { reason: 'manual' } }));
    return;
  }

  const promptEvent = deferredPrompt;
  deferredPrompt = null;

  // Show the Installing overlay BEFORE the browser dialog so it is
  // already on screen while the user confirms, and stays up during
  // the actual installation.
  progress('prompting');
  let outcome = 'dismissed';
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    outcome = choice?.outcome || 'dismissed';
  } catch {
    outcome = 'dismissed';
  }

  if (outcome !== 'accepted') {
    // The browser reports the dialog as dismissed. That can mean a
    // real cancel — but in Brave it also happens when the browser
    // silently declines to run the programmatic install. Per Noman's
    // rule the popup must NOT just vanish: it switches to the manual
    // steps for this browser and keeps watching for a completed
    // install (menu install → success → auto-close).
    progress('manual');
    return;
  }

  progress('installing');
  // From here the overlay closes only via:
  //  - `sr:app-installed` (InstallProgressModal listens and finishes), or
  //  - the modal's own long-wait fallback if the event never arrives.
}
