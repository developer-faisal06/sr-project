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

export async function promptInstall(): Promise<void> {
  if (isRunningAsInstalledApp()) {
    window.dispatchEvent(new CustomEvent('sr:install-help', { detail: { reason: 'already-installed' } }));
    return;
  }
  if (!deferredPrompt) {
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
    // The user cancelled the browser dialog — nothing is installing,
    // so the overlay closes.
    progress('close');
    return;
  }

  progress('installing');
  // From here the overlay closes only via:
  //  - `sr:app-installed` (InstallProgressModal listens and finishes), or
  //  - the modal's own long-wait fallback if the event never arrives.
}
