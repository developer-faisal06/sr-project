// PWA install flow.
//
// Chrome/Edge fire `beforeinstallprompt` when the site is installable;
// we capture it here (module scope, registered on first import) so any
// "Install App" menu item can trigger the native install dialog later —
// the event is single-use and cannot be re-created on demand. When no
// native prompt is available (iOS Safari, Firefox, already installed,
// or the browser has not offered one yet) we fall back to an
// instructions modal via the `sr:install-help` window event, which
// InstallHelpModal listens for.

let deferredPrompt: any = null;

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: any) => {
    e.preventDefault();
    deferredPrompt = e;
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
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

export async function promptInstall(): Promise<void> {
  if (isRunningAsInstalledApp()) {
    window.dispatchEvent(new CustomEvent('sr:install-help', { detail: { reason: 'already-installed' } }));
    return;
  }
  if (deferredPrompt) {
    try {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } catch {
      /* user dismissed or the prompt was already consumed */
    }
    deferredPrompt = null;
    return;
  }
  window.dispatchEvent(new CustomEvent('sr:install-help', { detail: { reason: 'manual' } }));
}
