import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Loader2 } from 'lucide-react';

// The "Installing…" overlay. Driven by `sr:install-progress` events
// from src/lib/installApp.ts. While the native install is in flight
// the overlay CANNOT be dismissed (no X, no backdrop click, no
// Escape): it closes only when installation completes — the
// `sr:app-installed` event — per Noman's explicit spec. If that event
// never arrives (a browser quirk), after a long wait it offers a
// manual Done button instead of trapping the user forever.
export default function InstallProgressModal() {
  const [state, setState] = useState<'hidden' | 'prompting' | 'installing' | 'done' | 'slow'>('hidden');
  const [mounted, setMounted] = useState(false);
  const slowTimer = useRef<any>(null);
  const doneTimer = useRef<any>(null);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    const clearTimers = () => {
      if (slowTimer.current) { clearTimeout(slowTimer.current); slowTimer.current = null; }
      if (doneTimer.current) { clearTimeout(doneTimer.current); doneTimer.current = null; }
    };

    const onProgress = (e: any) => {
      const s = e?.detail?.state;
      if (s === 'prompting' || s === 'installing') {
        clearTimers();
        setState(s);
        if (s === 'installing') {
          // Fallback only: if `appinstalled` never fires, after 30s
          // let the user close manually (the app may still have been
          // installed — the event is not guaranteed on every browser).
          slowTimer.current = setTimeout(() => setState('slow'), 30000);
        }
      } else if (s === 'close') {
        clearTimers();
        setState('hidden');
      }
    };

    const onInstalled = () => {
      clearTimers();
      setState((prev) => {
        if (prev === 'prompting' || prev === 'installing' || prev === 'slow') {
          doneTimer.current = setTimeout(() => setState('hidden'), 1600);
          return 'done';
        }
        return prev;
      });
    };

    window.addEventListener('sr:install-progress', onProgress);
    window.addEventListener('sr:app-installed', onInstalled);
    return () => {
      window.removeEventListener('sr:install-progress', onProgress);
      window.removeEventListener('sr:app-installed', onInstalled);
      clearTimers();
    };
  }, []);

  if (state === 'hidden' || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Installing SR Investment">
      <div className="relative w-full max-w-sm rounded-2xl border border-cyan-400/40 bg-[#07193d] shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-cyan-500 via-sky-400 to-blue-600" />
        <div className="p-6 text-center">
          {state === 'done' ? (
            <>
              <CheckCircle2 className="w-14 h-14 mx-auto text-emerald-400" />
              <h3 className="mt-4 text-lg font-black text-white">Installed successfully</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                SR Investment is now on your device. Open it any time from your home screen or app list.
              </p>
            </>
          ) : (
            <>
              <Loader2 className="w-14 h-14 mx-auto text-cyan-300 animate-spin" />
              <h3 className="mt-4 text-lg font-black text-white">Installing…</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {state === 'prompting'
                  ? 'Confirm the install in the browser dialog — the app is being added to your device.'
                  : 'Please wait — the app is being installed on your device. This window closes by itself when the install is complete.'}
              </p>
              {state === 'slow' && (
                <>
                  <p className="mt-3 text-xs leading-relaxed text-amber-300">
                    This is taking longer than usual. If the SR Investment icon already appeared on your home screen, the install is done.
                  </p>
                  <button type="button" onClick={() => setState('hidden')} className="mt-4 w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-black text-sm hover:brightness-110 transition cursor-pointer">
                    Done
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
