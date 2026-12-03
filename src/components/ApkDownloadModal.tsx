import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, FileDown, Globe, X } from 'lucide-react';
import { APK_DOWNLOAD_URL, promptInstallWeb } from '../lib/installApp';

// Shown on Android when "Install App" is tapped: the SR Investment
// APK download starts immediately (see startApkDownload in
// installApp.ts) and this modal tells the visitor exactly what to do
// with the downloaded file. The APK is a Trusted Web Activity shell
// around the live site — website updates reach the app automatically,
// and push notifications work through the phone's browser engine.
export default function ApkDownloadModal() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    const onDownload = () => setOpen(true);
    const onInstalled = () => setOpen(false);
    window.addEventListener('sr:apk-download', onDownload);
    window.addEventListener('sr:app-installed', onInstalled);
    return () => {
      window.removeEventListener('sr:apk-download', onDownload);
      window.removeEventListener('sr:app-installed', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open ]);

  if (!open || !mounted) return null;

  const li = (num: string, body: React.ReactNode) => (
    <li className="flex gap-2.5"><span className="font-black text-cyan-300">{num}.</span><span>{body}</span></li>
  );
  const b = (t: React.ReactNode) => <b className="text-white">{t}</b>;

  return createPortal(
    <div className="fixed inset-0 z-[245] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="Download the SR Investment app">
      <div className="relative w-full max-w-md rounded-2xl border border-cyan-400/40 bg-[#07193d] shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="h-1.5 w-full bg-gradient-to-r from-cyan-500 via-sky-400 to-blue-600" />
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3 mb-3">
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-cyan-400/10 border border-cyan-400/30 text-cyan-300 text-[10px] font-black uppercase tracking-wider">
              <Download className="w-3.5 h-3.5" /> Android App
            </span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>

          <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
            <FileDown className="w-5 h-5 text-emerald-400" /> Your app is downloading
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            The <b className="text-white">SR Investment</b> app file (sr-investment.apk) is downloading now. Then:
          </p>

          <ol className="mt-4 space-y-2.5 text-sm text-slate-200 list-none">
            {li('1', <>Open the downloaded file — tap the download notification, or find {b('sr-investment.apk')} in your {b('Downloads')} folder.</>)}
            {li('2', <>Tap {b('“Install”')}. If Android asks to allow installs from your browser, tap {b('Allow')} once — that is Android's normal question for any app downloaded outside the Play Store.</>)}
            {li('3', <>Tap {b('“Open”')} — SR Investment is now on your phone, with instant push alerts.</>)}
          </ol>

          <p className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2.5 text-xs leading-relaxed text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>The app always shows the latest website — every update we publish appears in the app automatically. No re-install is ever needed.</span>
          </p>

          <a href={APK_DOWNLOAD_URL} download="sr-investment.apk" className="mt-4 flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-sm hover:brightness-110 transition">
            <Download className="w-4 h-4" /> Download again
          </a>
          <button type="button" onClick={() => { setOpen(false); promptInstallWeb(); }} className="mt-2.5 flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-cyan-400/40 text-cyan-300 font-bold text-xs hover:bg-cyan-400/10 transition cursor-pointer">
            <Globe className="w-3.5 h-3.5" /> Install the web version instead (no file)
          </button>
          <button type="button" onClick={() => setOpen(false)} className="mt-2.5 w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-black text-sm hover:brightness-110 transition cursor-pointer">
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
