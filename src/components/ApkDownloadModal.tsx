import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, Loader2, X } from 'lucide-react';
import { APK_DOWNLOAD_URL, detectAppInstalled } from '../lib/installApp';

// Android APK install popup — Noman's final spec (2026-12-03):
// the website must behave like a website; NOTHING downloads on page
// open, ever. This popup can only be opened by MainNavigation's
// "Install App" click (direct React state — no window events), and
// it never downloads anything by itself: it checks whether the app
// is already installed, and otherwise shows ONE Download button —
// a plain link the visitor must tap. The browser's own download UI
// then shows the progress, and tapping the downloaded file installs
// it. There is deliberately no fetch/blob/auto-click anywhere in
// this flow, so an automatic download is impossible by construction.
type Phase = 'checking' | 'ready' | 'already';

const OPEN_APP_INTENT =
  'intent://srinvestmu.vercel.app/#Intent;scheme=https;package=com.srinvestment.app;action=android.intent.action.VIEW;end';

export default function ApkDownloadModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>('checking');
  const [mounted, setMounted] = useState(false);
  const runRef = useRef(0);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!open) return;
    const run = ++runRef.current;
    setPhase('checking');
    (async () => {
      let installed = false;
      try { installed = await detectAppInstalled(); } catch { installed = false; }
      if (runRef.current !== run) return;
      setPhase(installed ? 'already' : 'ready');
    })();
  }, [open ]);

  if (!open || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[245] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" aria-label="Install the SR Investment app">
      <div className="relative w-full max-w-sm rounded-2xl border border-cyan-400/40 bg-[#07193d] shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="h-1.5 w-full bg-gradient-to-r from-cyan-500 via-sky-400 to-blue-600" />
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer">
          <X className="w-4 h-4" />
        </button>
        <div className="p-6 text-center">
          {phase === 'checking' && (
            <>
              <Loader2 className="w-12 h-12 mx-auto text-cyan-300 animate-spin" />
              <p className="mt-4 text-sm font-bold text-slate-200">Checking…</p>
            </>
          )}

          {phase === 'ready' && (
            <>
              <Download className="w-12 h-12 mx-auto text-cyan-300" />
              <h3 className="mt-4 text-lg font-black text-white">SR Investment App</h3>
              <a
                href={APK_DOWNLOAD_URL}
                download="sr-investment.apk"
                className="mt-5 flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-emerald-500 text-slate-950 font-black text-sm hover:brightness-110 transition"
              >
                <Download className="w-4 h-4" /> Download
              </a>
            </>
          )}

          {phase === 'already' && (
            <>
              <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-400" />
              <h3 className="mt-4 text-base font-black text-white leading-snug">SR Investment is already installed on your device.</h3>
              <a href={OPEN_APP_INTENT} className="mt-5 flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-cyan-500 text-slate-950 font-black text-sm hover:brightness-110 transition">
                Open App
              </a>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
