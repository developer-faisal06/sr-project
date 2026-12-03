import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, Loader2, X } from 'lucide-react';
import { APK_DOWNLOAD_URL, detectAppInstalled } from '../lib/installApp';

// Android APK install popup — Noman's spec (2026-12-03), kept minimal
// on purpose: no extra text, just the state of the install.
//  1. Tap "Install App" → the popup first CHECKS whether the app is
//     already installed on this device (detectAppInstalled — the
//     browser's installed-apps check, linked to the APK through the
//     site's assetlinks; no extra permission is needed for it).
//  2. Already installed → the popup says so, with an Open App button.
//  3. Not installed → the APK downloads INSIDE the popup with a live
//     progress bar ("Downloading…") for exactly as long as the
//     download takes; when it finishes, the file is saved to the
//     device and the popup switches to a single Install button,
//     which opens the downloaded file so Android's installer runs.
type Phase = 'hidden' | 'checking' | 'downloading' | 'ready' | 'already' | 'error';

const OPEN_APP_INTENT =
  'intent://srinvestmu.vercel.app/#Intent;scheme=https;package=com.srinvestment.app;action=android.intent.action.VIEW;end';

export default function ApkDownloadModal() {
  const [phase, setPhase] = useState<Phase>('hidden');
  const [mounted, setMounted] = useState(false);
  const [received, setReceived] = useState(0);
  const [total, setTotal] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const phaseRef = useRef<Phase>('hidden');
  phaseRef.current = phase;

  useEffect(() => { setMounted(true); }, []);

  const close = () => {
    abortRef.current?.abort();
    if (blobUrlRef.current) { URL.revokeObjectURL(blobUrlRef.current); blobUrlRef.current = null; }
    setPhase('hidden');
  };

  const saveBlob = (blob: Blob) => {
    if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    const url = URL.createObjectURL(blob);
    blobUrlRef.current = url;
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sr-investment.apk';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const startDownload = async () => {
    setReceived(0);
    setTotal(0);
    setPhase('downloading');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await fetch(APK_DOWNLOAD_URL, { signal: ctrl.signal });
      if (!res.ok || !res.body) throw new Error('download failed');
      const len = Number(res.headers.get('content-length') || 0);
      if (len > 0) setTotal(len);
      const reader = res.body.getReader();
      const chunks: BlobPart[] = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value as BlobPart);
          got += value.byteLength;
          setReceived(got);
        }
      }
      if (phaseRef.current === 'hidden') return;
      saveBlob(new Blob(chunks, { type: 'application/vnd.android.package-archive' }));
      setPhase('ready');
    } catch {
      if (phaseRef.current !== 'hidden') setPhase('error');
    }
  };

  const begin = async () => {
    setPhase('checking');
    let installed = false;
    try { installed = await detectAppInstalled(); } catch { installed = false; }
    if (phaseRef.current === 'hidden') return;
    if (installed) {
      setPhase('already');
      return;
    }
    startDownload();
  };

  useEffect(() => {
    const onStart = () => { begin(); };
    const onInstalled = () => { if (phaseRef.current !== 'hidden') close(); };
    window.addEventListener('sr:apk-install', onStart);
    window.addEventListener('sr:app-installed', onInstalled);
    return () => {
      window.removeEventListener('sr:apk-install', onStart);
      window.removeEventListener('sr:app-installed', onInstalled);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === 'hidden' || !mounted) return null;

  const pct = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
  const mb = (n: number) => (n / 1048576).toFixed(1);

  return createPortal(
    <div className="fixed inset-0 z-[245] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Install the SR Investment app">
      <div className="relative w-full max-w-sm rounded-2xl border border-cyan-400/40 bg-[#07193d] shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-cyan-500 via-sky-400 to-blue-600" />
        <button type="button" onClick={close} aria-label="Close" className="absolute top-3 right-3 p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer">
          <X className="w-4 h-4" />
        </button>
        <div className="p-6 text-center">
          {phase === 'checking' && (
            <>
              <Loader2 className="w-12 h-12 mx-auto text-cyan-300 animate-spin" />
              <p className="mt-4 text-sm font-bold text-slate-200">Checking…</p>
            </>
          )}

          {phase === 'downloading' && (
            <>
              <Download className="w-12 h-12 mx-auto text-cyan-300" />
              <h3 className="mt-4 text-lg font-black text-white">Downloading…</h3>
              <div className="mt-4 h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-200" style={{ width: total > 0 ? `${pct}%` : '40%' }} />
              </div>
              <p className="mt-2.5 text-xs font-bold text-slate-300">
                {total > 0 ? <>{pct}% · {mb(received)} MB / {mb(total)} MB</> : <>{mb(received)} MB</>}
              </p>
            </>
          )}

          {phase === 'ready' && (
            <>
              <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-400" />
              <h3 className="mt-4 text-lg font-black text-white">Download complete</h3>
              <a
                href={blobUrlRef.current || APK_DOWNLOAD_URL}
                download="sr-investment.apk"
                className="mt-5 flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-emerald-500 text-slate-950 font-black text-sm hover:brightness-110 transition"
              >
                <Download className="w-4 h-4" /> Install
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

          {phase === 'error' && (
            <>
              <h3 className="mt-2 text-base font-black text-white">Download failed</h3>
              <button type="button" onClick={startDownload} className="mt-5 w-full py-3 rounded-xl bg-cyan-500 text-slate-950 font-black text-sm hover:brightness-110 transition cursor-pointer">
                Try again
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
