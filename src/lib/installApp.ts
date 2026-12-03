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

// Brave detection is async (navigator.brave.isBrave), so start it at
// module load and cache the answer: by the time a visitor taps
// Install App we can know SYNCHRONOUSLY whether this is Brave — and
// in Brave the programmatic prompt must not be tried at all (see
// promptInstall).
let braveCache: boolean | null = null;

if (typeof window !== 'undefined') {
  try {
    const navBrave: any = (window.navigator as any)?.brave;
    if (navBrave?.isBrave) {
      navBrave.isBrave().then((v: boolean) => { braveCache = !!v; }).catch(() => {});
    }
  } catch { /* not Brave */ }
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
// Per Noman's 2026-12-03 spec the item is hidden ONLY while running
// inside the installed app itself (standalone) — when the app is
// installed but the visitor is in a browser, the item stays visible
// and tapping it reports "already installed" (the check runs inside
// the install flow, see promptInstall / ApkDownloadModal).
export function useAppInstalled(): boolean {
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    let alive = true;
    const check = () => { if (alive) setInstalled(isRunningAsInstalledApp()); };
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

function progress(state: string, extra?: Record<string, any>) {
  window.dispatchEvent(new CustomEvent('sr:install-progress', { detail: { state, ...(extra || {}) } }));
}

// Which browser family is this? Brave hides its name from the user
// agent (privacy), so it is detected through navigator.brave — the
// sync guess comes first, the async Brave check refines it. The
// install steps differ per browser, and Brave has an extra gotcha:
// its Shields can block the service worker an install depends on.
export type BrowserKind = 'ios' | 'brave' | 'firefox' | 'opera' | 'samsung' | 'edge' | 'android' | 'desktop';

export function guessBrowserKind(): BrowserKind {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && 'ontouchend' in document)) return 'ios';
  if (/firefox/i.test(ua)) return 'firefox';
  if (/opr\/|opera/i.test(ua)) return 'opera';
  if (/samsungbrowser/i.test(ua)) return 'samsung';
  if (/edg/i.test(ua)) return 'edge';
  if (/android/i.test(ua)) return 'android';
  return 'desktop';
}

export const BROWSER_LABELS: Record<BrowserKind, string> = {
  ios: 'Safari (iPhone/iPad)',
  brave: 'Brave',
  firefox: 'Firefox',
  opera: 'Opera',
  samsung: 'Samsung Internet',
  edge: 'Microsoft Edge',
  android: 'Chrome',
  desktop: 'Chrome / Chromium'
};

// ---------------------------------------------------------------------------
// Live install diagnosis — Noman's requirement: when an install cannot
// happen, the site itself must SAY why, naming the problem found in
// the visitor's own browser ("your browser's X is why this won't
// install") instead of failing silently. diagnoseInstall() checks, in
// the visitor's real browser: service-worker state (blocked by Brave
// Shields / private mode → the #1 silent killer), whether the app is
// already installed, whether the browser has offered the one-tap
// prompt, and which install route the browser family supports.
// ---------------------------------------------------------------------------

export interface InstallProblem {
  code: string;
  blocking: boolean;
  title: string;
  detail: string;
  fix?: string;
}

export interface InstallDiagnosis {
  kind: BrowserKind;
  label: string;
  promptReady: boolean;
  swState: 'active' | 'waiting' | 'none' | 'unsupported';
  alreadyInstalled: boolean;
  standalone: boolean;
  problems: InstallProblem[];
}

export async function diagnoseInstall(): Promise<InstallDiagnosis> {
  const kind = await refineBrowserKind(guessBrowserKind());
  const standalone = isRunningAsInstalledApp();
  const alreadyInstalled = standalone || (await detectAppInstalled());

  let swState: InstallDiagnosis['swState'] = 'unsupported';
  if ('serviceWorker' in navigator) {
    try {
      let reg = await navigator.serviceWorker.getRegistration('/');
      if (!reg) {
        // Not registered (blocked at first load?) — try once more.
        try { reg = await navigator.serviceWorker.register('/sw.js'); } catch { /* blocked */ }
        if (reg) await new Promise((r) => setTimeout(r, 800));
        reg = (await navigator.serviceWorker.getRegistration('/')) || reg;
      }
      swState = reg?.active ? 'active' : reg ? 'waiting' : 'none';
    } catch {
      swState = 'none';
    }
  }

  const promptReady = hasNativeInstallPrompt();
  const problems: InstallProblem[] = [];

  if (!standalone && alreadyInstalled) {
    problems.push({
      code: 'already-installed',
      blocking: true,
      title: 'The app is already installed on this device',
      detail: 'That is why the browser will not install it again. Look for the SR Investment icon in your app list (swipe up on the home screen) — it is already there.',
    });
  }

  if (!standalone && (swState === 'none' || swState === 'unsupported')) {
    problems.push({
      code: 'sw-blocked',
      blocking: true,
      title: 'Your browser is blocking the app worker',
      detail:
        kind === 'brave'
          ? 'The install needs a small background worker (a service worker). Brave Shields — or a private window — is preventing it from running on this site, so Brave cannot prepare the app.'
          : 'The install needs a small background worker (a service worker), and your browser is preventing it from running on this site. This also happens in private / incognito windows.',
      fix:
        kind === 'brave'
          ? 'Tap the lion (Shields) icon in the address bar → turn Shields DOWN for this site → reload the page → tap Install App again.'
          : 'Open the site in a normal (non-private) browser window, allow site data/cookies for it, then try again.',
    });
  }

  if (!standalone && !alreadyInstalled && swState === 'active' && !promptReady) {
    if (kind === 'brave') {
      problems.push({
        code: 'brave-no-prompt',
        blocking: true,
        title: 'Brave has not offered the one-tap install',
        detail: 'Everything on the site is ready, but Brave itself has not released its automatic install for this visit — with Shields up, Brave often withholds it.',
        fix: 'Install from the ⋮ menu → “Install app”, or: lion icon → Shields DOWN → reload → tap Install App again.',
      });
    } else if (kind === 'firefox') {
      problems.push({
        code: 'menu-only',
        blocking: false,
        title: 'Firefox installs from its own menu',
        detail: 'Firefox does not let websites start an install — the button lives in the browser menu. This site fully supports it: Firefox will offer “Install” because the site meets every requirement.',
      });
    } else if (kind === 'opera') {
      problems.push({
        code: 'menu-only',
        blocking: false,
        title: 'Opera installs from its own menu',
        detail: 'Opera does not let websites start an install — use Opera’s menu as shown below and the app icon will be added to your home screen.',
      });
    } else if (kind === 'ios') {
      problems.push({
        code: 'menu-only',
        blocking: false,
        title: 'iPhone installs from the Share menu',
        detail: 'Apple only allows the install from Safari’s Share sheet — no website can start it directly. Follow the three steps below.',
      });
    } else {
      problems.push({
        code: 'prompt-pending',
        blocking: false,
        title: 'One-tap install is not ready in this visit yet',
        detail: 'Your browser offers the automatic install after the site has been open a short while. You can wait a few seconds and tap Install App again — or install right now from the browser menu below.',
      });
    }
  }

  return {
    kind,
    label: BROWSER_LABELS[kind],
    promptReady,
    swState,
    alreadyInstalled,
    standalone,
    problems,
  };
}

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

// ---------------------------------------------------------------------------
// Android APK (TWA) — Noman's decision 2026-12-03: on Android, "Install
// App" downloads the real SR Investment APK (a Trusted Web Activity
// shell around this site, signed with the project's release key and
// verified through /.well-known/assetlinks.json). The app renders the
// LIVE website, so every site update reaches app users automatically
// with no APK re-release, and web push / location work through the
// phone's browser engine with notification delegation enabled.
// iOS and desktop keep the PWA flow (promptInstallWeb).
// ---------------------------------------------------------------------------

export const APK_DOWNLOAD_URL = '/downloads/sr-investment.apk';

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent || '');
}

export function startApkDownload(): void {
  // Opens the APK install popup, which first checks whether the app
  // is already installed on this device (detectAppInstalled — the
  // browser's installed-apps check, linked to the APK through
  // assetlinks; no extra permission is needed) and only downloads
  // when it is not, showing real download progress and then an
  // Install button (Noman's spec, 2026-12-03).
  window.dispatchEvent(new CustomEvent('sr:apk-install'));
}

export async function promptInstall(): Promise<void> {
  if (isRunningAsInstalledApp()) {
    window.dispatchEvent(new CustomEvent('sr:install-help', { detail: { reason: 'already-installed' } }));
    return;
  }
  if (isAndroidDevice()) {
    startApkDownload();
    return;
  }
  return promptInstallWeb();
}

export async function promptInstallWeb(): Promise<void> {
  if (isRunningAsInstalledApp()) {
    window.dispatchEvent(new CustomEvent('sr:install-help', { detail: { reason: 'already-installed' } }));
    return;
  }
  if (braveCache === true) {
    // Brave (verified on Noman's phone, 2026-12-03, even after the
    // prompt-first fix in ced7a32): Brave drops the programmatic
    // prompt the instant it is called — the dialog flashes and cuts
    // out, nothing installs. Do not put the visitor through that
    // flash at all: go straight to the stable steps modal (Brave
    // ⋮-menu install + Shields fix + Open-in-Chrome escape hatch),
    // which stays on screen and watches for a completed install.
    progress('manual-watch');
    window.dispatchEvent(new CustomEvent('sr:install-help', { detail: { reason: 'manual' } }));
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

  // prompt() is called FIRST, with literally nothing between the
  // visitor's tap and the browser — no state update, no overlay
  // render, no await. Chrome forgives work in between; stricter
  // browsers (Brave) can treat the gesture as spent and silently
  // drop the install, which is exactly the failure Noman hit:
  // every check passed, the Installing popup flashed, nothing
  // installed. The overlay is dispatched immediately after.
  const startedAt = Date.now();
  const promptPromise = (() => {
    try {
      return promptEvent.prompt();
    } catch {
      return Promise.resolve();
    }
  })();
  progress('prompting');
  let outcome = 'dismissed';
  try {
    await promptPromise;
    const choice = await promptEvent.userChoice;
    outcome = choice?.outcome || 'dismissed';
  } catch {
    outcome = 'dismissed';
  }

  if (outcome !== 'accepted') {
    // The browser reports the dialog as dismissed. That can mean a
    // real cancel — but a dismissal that comes back in under ~800ms
    // is not a human decision: the browser dropped the install the
    // moment it was requested (Brave does this). The popup must NOT
    // just vanish either way: it switches to the manual steps for
    // this browser, names the instant-drop when it happened, and
    // keeps watching for a completed install (menu install →
    // success → auto-close).
    progress('manual', { fastDrop: Date.now() - startedAt < 800 });
    return;
  }

  progress('installing');
  // From here the overlay closes only via:
  //  - `sr:app-installed` (InstallProgressModal listens and finishes), or
  //  - the modal's own long-wait fallback if the event never arrives.
}
