import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import { detectAppInstalled, diagnoseInstall, guessBrowserKind, refineBrowserKind, type BrowserKind, type InstallDiagnosis } from '../lib/installApp';
import { DiagnosisSummary, InstallSteps, OpenInChromeButton } from './InstallHelpModal';

// The install overlay, driven by `sr:install-progress` events from
// src/lib/installApp.ts. Noman's rules:
//  - While an install is in flight the popup stays and CANNOT be
//    dismissed (no X, no backdrop click, no Escape).
//  - It closes only when the install is VERIFIED complete — the
//    `appinstalled` event, or a positive detectAppInstalled() poll
//    (some browsers, Brave included, do not always fire the event).
//  - If the browser silently drops the programmatic install (Brave
//    does this), the popup does NOT vanish: it switches to the
//    manual steps for that browser and keeps watching — a menu
//    install still completes → success → auto-close. Only in that
//    not-installing state may the visitor close it by hand.
export default function InstallProgressModal() {
  const [state, setState] = useState<'hidden' | 'prompting' | 'installing' | 'manual' | 'done'>('hidden');
  const [mounted, setMounted] = useState(false);
  const [kind, setKind] = useState<BrowserKind>('desktop');
  const [diagnosis, setDiagnosis] = useState<InstallDiagnosis | null>(null);
  const [fastDrop, setFastDrop] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const manualWatchRef = useRef(false);
  const timers = useRef<any[]>([]);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    const later = (fn: () => void, ms: number) => {
      const t = setTimeout(fn, ms);
      timers.current.push(t);
      return t;
    };
    const clearTimers = () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };

    const succeed = () => {
      clearTimers();
      manualWatchRef.current = false;
      setState('done');
      later(() => setState('hidden'), 1600);
    };

    // Verification polling: while an install is in flight (or the
    // visitor is following the manual steps), ask the browser every
    // few seconds whether the app is now installed.
    let poll: any = null;
    const startPolling = (maxMs: number) => {
      if (poll) clearInterval(poll);
      const started = Date.now();
      poll = setInterval(async () => {
        if (Date.now() - started > maxMs) {
          stopPolling();
          if (stateRef.current === 'installing') setState('manual');
          manualWatchRef.current = false;
          return;
        }
        if (await detectAppInstalled()) {
          stopPolling();
          succeed();
        }
      }, 2500);
    };
    const stopPolling = () => {
      if (poll) { clearInterval(poll); poll = null; }
    };

    const onProgress = (e: any) => {
      const s = e?.detail?.state;
      const guess = guessBrowserKind();
      setKind(guess);
      refineBrowserKind(guess).then(setKind);
      if (s === 'prompting' || s === 'installing') {
        manualWatchRef.current = false;
        setState(s);
        if (s === 'installing') startPolling(45000);
      } else if (s === 'manual') {
        setState('manual');
        setFastDrop(!!e?.detail?.fastDrop);
        setDiagnosis(null);
        diagnoseInstall().then((d) => { setDiagnosis(d); setKind(d.kind); }).catch(() => {});
        startPolling(120000);
      } else if (s === 'manual-watch') {
        // The help modal is showing the steps; watch quietly so a
        // completed menu install still gets its success close.
        manualWatchRef.current = true;
        startPolling(120000);
      } else if (s === 'close') {
        clearTimers();
        stopPolling();
        manualWatchRef.current = false;
        setState('hidden');
      }
    };

    const onInstalled = () => {
      if (stateRef.current !== 'hidden' || manualWatchRef.current) {
        stopPolling();
        succeed();
      }
    };

    window.addEventListener('sr:install-progress', onProgress);
    window.addEventListener('sr:app-installed', onInstalled);
    return () => {
      window.removeEventListener('sr:install-progress', onProgress);
      window.removeEventListener('sr:app-installed', onInstalled);
      clearTimers();
      stopPolling();
    };
  }, []);

  if (state === 'hidden' || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Installing SR Investment">
      <div className="relative w-full max-w-sm rounded-2xl border border-cyan-400/40 bg-[#07193d] shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-cyan-500 via-sky-400 to-blue-600" />
        <div className="p-6">
          {state === 'done' ? (
            <div className="text-center">
              <CheckCircle2 className="w-14 h-14 mx-auto text-emerald-400" />
              <h3 className="mt-4 text-lg font-black text-white">Installed successfully</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                SR Investment is now on your device. Open it any time from your home screen or app list.
              </p>
            </div>
          ) : state === 'manual' ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-lg font-black text-white">Install from the browser menu</h3>
                <button type="button" onClick={() => setState('hidden')} aria-label="Close" className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer shrink-0">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Your browser stopped the automatic install, so finish it from the menu — this window closes by
                itself the moment the install completes:
              </p>
              {fastDrop && (
                <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2.5 text-xs leading-relaxed text-amber-200">
                  Your browser dropped the automatic install the instant it was requested — no person cancels
                  that fast. The block is inside the browser, not this site. Use the menu steps below, or open
                  the page in Chrome where the install goes through in one tap.
                </p>
              )}
              {diagnosis && <DiagnosisSummary diagnosis={diagnosis} />}
              <InstallSteps kind={kind} />
              <OpenInChromeButton kind={kind} />
            </>
          ) : (
            <div className="text-center">
              <Loader2 className="w-14 h-14 mx-auto text-cyan-300 animate-spin" />
              <h3 className="mt-4 text-lg font-black text-white">Installing…</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {state === 'prompting'
                  ? 'Confirm the install in the browser dialog — the app is being added to your device.'
                  : 'Please wait — the app is being installed on your device. This window closes by itself when the install is complete.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
