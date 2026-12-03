import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Download, ExternalLink, Loader2, RefreshCw, Share, ShieldAlert, X } from 'lucide-react';
import { diagnoseInstall, guessBrowserKind, refineBrowserKind, type BrowserKind, type InstallDiagnosis } from '../lib/installApp';

// Compact rendering of the problems a live diagnosis found in the
// visitor's own browser — used by the progress modal's manual state.
export function DiagnosisSummary({ diagnosis }: { diagnosis: InstallDiagnosis }) {
  const shown = diagnosis.problems.filter((p) => p.blocking);
  if (shown.length === 0) return null;
  return (
    <div className="mt-4 space-y-2.5 text-left">
      {shown.map((p) => (
        <div key={p.code} className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-xs font-black text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Problem in {diagnosis.label}: {p.title}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-amber-100/80">{p.detail}</p>
          {p.fix && <p className="mt-1.5 text-xs leading-relaxed text-amber-200"><b>Fix:</b> {p.fix}</p>}
        </div>
      ))}
    </div>
  );
}

// Android escape hatch: when the visitor's own browser (Brave,
// Firefox, Opera…) refuses to install, one tap re-opens this exact
// page in Chrome — where the one-tap install works — through an
// Android intent URL. Rendered only on Android and only when the
// current browser is not already Chrome.
export function OpenInChromeButton({ kind }: { kind: BrowserKind }) {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;
  if (!/android/i.test(navigator.userAgent || '')) return null;
  if (kind === 'android' || kind === 'desktop' || kind === 'ios') return null;
  const { host, pathname, href } = window.location;
  const intent = `intent://${host}${pathname}#Intent;scheme=https;package=com.android.chrome;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(href)};end`;
  return (
    <a
      href={intent}
      className="mt-4 flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-sm hover:brightness-110 transition"
    >
      <ExternalLink className="w-4 h-4" /> Open in Chrome &amp; install there
    </a>
  );
}

// The exact install steps for the visitor's browser. Brave gets an
// extra note: its Shields can block the service worker an install
// depends on, so if the menu has no working "Install app", lowering
// Shields for this site is the fix.
export function InstallSteps({ kind }: { kind: BrowserKind }) {
  const n = (t: React.ReactNode) => <span className="font-black text-cyan-300">{t}</span>;
  const b = (t: React.ReactNode) => <b className="text-white">{t}</b>;
  const li = (num: string, body: React.ReactNode) => (
    <li className="flex gap-2.5"><span className="font-black text-cyan-300">{num}.</span><span>{body}</span></li>
  );

  if (kind === 'ios') {
    return (
      <ol className="mt-4 space-y-2.5 text-sm text-slate-200 list-none">
        {li('1', <>Tap the <Share className="inline w-4 h-4 -mt-0.5 text-cyan-300" /> {b('Share')} button in Safari.</>)}
        {li('2', <>Scroll down and tap {b('“Add to Home Screen”')}.</>)}
        {li('3', <>Tap {b('“Add”')} — the SR Investment icon appears on your home screen.</>)}
      </ol>
    );
  }
  if (kind === 'brave') {
    return (
      <>
        <ol className="mt-4 space-y-2.5 text-sm text-slate-200 list-none">
          {li('1', <>Tap the {b('⋮ menu')} at the top right of Brave.</>)}
          {li('2', <>Tap {b('“Install app”')} (or {b('“Add to Home screen”')}).</>)}
          {li('3', <>Tap {b('“Install”')} and wait a few seconds — the icon lands in your app list.</>)}
        </ol>
        <p className="mt-4 flex gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2.5 text-xs leading-relaxed text-amber-200">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            No “Install app” in the menu, or it still fails? Tap the <b>lion (Shields) icon</b> in the address bar,
            turn <b>Shields DOWN</b> for this site, reload the page, then try again — Shields can block the worker
            the install needs.
          </span>
        </p>
      </>
    );
  }
  if (kind === 'firefox') {
    return (
      <ol className="mt-4 space-y-2.5 text-sm text-slate-200 list-none">
        {li('1', <>Tap the {b('⋮ menu')} at the top right of Firefox.</>)}
        {li('2', <>Tap {b('“Add to Home screen”')}.</>)}
        {li('3', <>Tap {b('“Add”')} — the SR Investment shortcut appears on your home screen.</>)}
      </ol>
    );
  }
  if (kind === 'opera') {
    return (
      <ol className="mt-4 space-y-2.5 text-sm text-slate-200 list-none">
        {li('1', <>Tap the {b('⋮ menu')} in Opera (or the red {b('“O”')} menu).</>)}
        {li('2', <>Tap {b('“Add to Home screen”')} — on newer Opera versions it may say {b('“Install”')}.</>)}
        {li('3', <>Tap {b('“Add” / “Install”')} — the SR Investment icon appears on your home screen.</>)}
      </ol>
    );
  }
  if (kind === 'android' || kind === 'samsung' || kind === 'edge') {
    return (
      <ol className="mt-4 space-y-2.5 text-sm text-slate-200 list-none">
        {li('1', <>Tap the {b('⋮ menu')} in your browser (top right).</>)}
        {li('2', <>Tap {b('“Install app”')} (or {b('“Add to Home screen”')}).</>)}
        {li('3', <>Tap {b('“Install”')} — done, the icon is in your app list and home screen.</>)}
      </ol>
    );
  }
  return (
    <ol className="mt-4 space-y-2.5 text-sm text-slate-200 list-none">
      {li('1', <>Look for the <Download className="inline w-4 h-4 -mt-0.5 text-cyan-300" /> {b('install icon')} at the right end of the address bar.</>)}
      {li('2', <>Or open the browser {b('⋮ menu')} and choose {b('“Install SR Investment”')}.</>)}
      {li('3', <>Click {b('“Install”')} — the app opens in its own window and appears in your apps.</>)}
    </ol>
  );
}

// Shown when the browser offers no one-tap install prompt (iOS
// Safari, Firefox, Brave without a captured prompt…). Opened via the
// `sr:install-help` window event from src/lib/installApp.ts. If the
// visitor completes the install from the browser menu while this is
// open, it closes itself (the progress modal shows the success).
export default function InstallHelpModal() {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<'manual' | 'already-installed'>('manual');
  const [mounted, setMounted] = useState(false);
  const [kind, setKind] = useState<BrowserKind>('desktop');
  const [diagnosis, setDiagnosis] = useState<InstallDiagnosis | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  const runDiagnosis = async () => {
    setChecking(true);
    try {
      const d = await diagnoseInstall();
      setDiagnosis(d);
      setKind(d.kind);
    } catch {
      setDiagnosis(null);
    }
    setChecking(false);
  };

  useEffect(() => {
    const onHelp = (e: any) => {
      const r = e?.detail?.reason === 'already-installed' ? 'already-installed' : 'manual';
      setReason(r);
      const guess = guessBrowserKind();
      setKind(guess);
      refineBrowserKind(guess).then(setKind);
      setDiagnosis(null);
      setOpen(true);
      if (r === 'manual') runDiagnosis();
    };
    const onInstalled = () => setOpen(false);
    window.addEventListener('sr:install-help', onHelp);
    window.addEventListener('sr:app-installed', onInstalled);
    return () => {
      window.removeEventListener('sr:install-help', onHelp);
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

  const isPhone = kind === 'ios' || kind === 'android' || kind === 'brave' || kind === 'firefox' || kind === 'samsung';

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

              {/* Live diagnosis of THIS visitor's browser: if something
                  in the browser blocks the install, the site says so
                  here — what the problem is and how to fix it. */}
              {checking ? (
                <p className="mt-3 flex items-center gap-2 text-sm text-slate-300">
                  <Loader2 className="w-4 h-4 animate-spin text-cyan-300" /> Checking your browser…
                </p>
              ) : diagnosis ? (
                <>
                  {diagnosis.problems.some((p) => p.blocking) ? (
                    <DiagnosisSummary diagnosis={diagnosis} />
                  ) : (
                    <p className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2.5 text-xs leading-relaxed text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>Your browser ({diagnosis.label}) passed every check — nothing is blocking the install. {diagnosis.problems[0]?.detail || 'Follow the steps below.'}</span>
                    </p>
                  )}
                  {diagnosis.problems.filter((p) => !p.blocking).map((p) => (
                    <p key={p.code} className="mt-2.5 text-xs leading-relaxed text-slate-400">{p.detail}</p>
                  ))}
                </>
              ) : (
                <p className="mt-2 text-sm text-slate-300">
                  Get the app on your {isPhone ? 'phone' : 'computer'} — full screen, fast, with instant alerts. It takes a few seconds:
                </p>
              )}

              <InstallSteps kind={kind} />
              <OpenInChromeButton kind={kind} />

              <button type="button" onClick={runDiagnosis} disabled={checking} className="mt-4 w-full py-2 rounded-xl border border-cyan-400/40 text-cyan-300 font-bold text-xs hover:bg-cyan-400/10 transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5">
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} /> Recheck my browser
              </button>
            </>
          )}

          <button type="button" onClick={() => setOpen(false)} className="mt-3 w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-black text-sm hover:brightness-110 transition cursor-pointer">
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
