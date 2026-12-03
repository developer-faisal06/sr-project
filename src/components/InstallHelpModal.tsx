import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, X } from 'lucide-react';

// Shown when the browser offers no one-tap install prompt (iOS Safari,
// Firefox) or the app is already installed. Opened via the
// `sr:install-help` window event dispatched by src/lib/installApp.ts.
export default function InstallHelpModal() {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<'manual' | 'already-installed'>('manual');
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    const onHelp = (e: any) => {
      setReason(e?.detail?.reason === 'already-installed' ? 'already-installed' : 'manual');
      setOpen(true);
    };
    window.addEventListener('sr:install-help', onHelp);
    return () => window.removeEventListener('sr:install-help', onHelp);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open ]);

  if (!open || !mounted) return null;

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && 'ontouchend' in document);
  const isAndroid = /android/i.test(ua);

  return createPortal(
    <div className="fixed inset-0 z-[240] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="Install the SR Investment app">
      <div className="relative w-full max-w-md rounded-2xl border border-cyan-400/40 bg-[#07193d] shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="h-1.5 w-full bg-gradient-to-r from-cyan-500 via-sky-400 to-blue-600" />
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3 mb-3">
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-cyan-400/10 border border-cyan-400/30 text-cyan-300 text-[10px] font-black uppercase tracking-wider">
              <Download className="w-3.5 h-3.5" /> Install App
            </span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>

          {reason === 'already-installed' ? (
            <>
              <h3 className="text-base sm:text-lg font-black text-white">You already have the app</h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-200">
                SR Investment is already installed on this device — you are using the app right now. Look for the
                <b className="text-white"> SR Investment </b> icon on your home screen or in your app list.
              </p>
            </>
          ) : (
            <>
              <h3 className="text-base sm:text-lg font-black text-white">Install SR Investment</h3>
              <p className="mt-2 text-sm text-slate-300">
                Get the app on your {isAndroid || isIOS ? 'phone' : 'computer'} — full screen, fast, with instant alerts. It takes a few seconds:
              </p>
              {isIOS ? (
                <ol className="mt-4 space-y-2.5 text-sm text-slate-200 list-none">
                  <li className="flex gap-2.5"><span className="font-black text-cyan-300">1.</span><span>Tap the <Share className="inline w-4 h-4 -mt-0.5 text-cyan-300" /> <b className="text-white">Share</b> button in Safari.</span></li>
                  <li className="flex gap-2.5"><span className="font-black text-cyan-300">2.</span><span>Scroll down and tap <b className="text-white">“Add to Home Screen”</b>.</span></li>
                  <li className="flex gap-2.5"><span className="font-black text-cyan-300">3.</span><span>Tap <b className="text-white">“Add”</b> — the SR Investment icon appears on your home screen.</span></li>
                </ol>
              ) : isAndroid ? (
                <ol className="mt-4 space-y-2.5 text-sm text-slate-200 list-none">
                  <li className="flex gap-2.5"><span className="font-black text-cyan-300">1.</span><span>Tap the <b className="text-white">⋮ menu</b> in your browser (top right).</span></li>
                  <li className="flex gap-2.5"><span className="font-black text-cyan-300">2.</span><span>Tap <b className="text-white">“Install app”</b> (or “Add to Home screen”).</span></li>
                  <li className="flex gap-2.5"><span className="font-black text-cyan-300">3.</span><span>Tap <b className="text-white">“Install”</b> — done, the icon is on your home screen.</span></li>
                </ol>
              ) : (
                <ol className="mt-4 space-y-2.5 text-sm text-slate-200 list-none">
                  <li className="flex gap-2.5"><span className="font-black text-cyan-300">1.</span><span>Look for the <Download className="inline w-4 h-4 -mt-0.5 text-cyan-300" /> <b className="text-white">install icon</b> at the right end of the address bar.</span></li>
                  <li className="flex gap-2.5"><span className="font-black text-cyan-300">2.</span><span>Or open the browser <b className="text-white">⋮ menu</b> and choose <b className="text-white">“Install SR Investment”</b>.</span></li>
                  <li className="flex gap-2.5"><span className="font-black text-cyan-300">3.</span><span>Click <b className="text-white">“Install”</b> — the app opens in its own window and appears in your apps.</span></li>
                </ol>
              )}
            </>
          )}

          <button type="button" onClick={() => setOpen(false)} className="mt-5 w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-black text-sm hover:brightness-110 transition cursor-pointer">
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
