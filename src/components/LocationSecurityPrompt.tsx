import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck, MapPin, MapPinOff, X } from 'lucide-react';
import { resolveLocationPrompt } from '../lib/sessionTracker';

// One-time, honest security prompt shown shortly after login. The
// copy explains exactly why location is requested (account security /
// preventing unauthorized logins); pressing "Allow Location Access"
// then triggers the browser's own permission dialog — the browser
// prompt itself is the final consent step and cannot be altered.
export default function LocationSecurityPrompt() {
  const [open, setOpen] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    const show = () => setOpen(true);
    const showBlocked = () => { setOpen(false); setBlocked(true); };
    window.addEventListener('sr:location-prompt', show);
    window.addEventListener('sr:location-blocked', showBlocked);
    return () => {
      window.removeEventListener('sr:location-prompt', show);
      window.removeEventListener('sr:location-blocked', showBlocked);
    };
  }, []);

  if (blocked && mounted) {
    return createPortal(
      <div className="fixed inset-0 z-[230] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Location is blocked in your browser">
        <div className="relative w-full max-w-md rounded-2xl border border-amber-400/40 bg-[#07193d] shadow-2xl overflow-hidden">
          <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500" />
          <div className="p-5 sm:p-6">
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-rose-400/10 border border-rose-400/30 text-rose-300 text-[10px] font-black uppercase tracking-wider">
              <MapPinOff className="w-3.5 h-3.5" /> Location Blocked
            </span>
            <h3 className="mt-4 text-lg font-black text-white">Location Is Blocked in Your Browser</h3>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
              Your browser is currently blocking location access for this site, so we could not
              verify this device. To turn it on:
            </p>
            <ol className="mt-3 space-y-2 text-sm leading-relaxed text-slate-300 list-decimal list-inside">
              <li>Tap the <strong className="text-white">lock / tune icon</strong> in the address bar.</li>
              <li>Open <strong className="text-white">Permissions</strong> (or Site settings).</li>
              <li>Set <strong className="text-white">Location</strong> to <strong className="text-white">Allow</strong>.</li>
              <li>Reload the page — we will verify your device automatically.</li>
            </ol>
            <p className="mt-3 text-[12px] leading-relaxed text-slate-500">
              In Brave, you may also need to allow location under Settings → Site Settings → Location.
            </p>
            <button
              type="button"
              onClick={() => setBlocked(false)}
              className="mt-5 w-full py-3 rounded-xl bg-amber-400 text-slate-950 font-black text-sm hover:brightness-110 transition cursor-pointer"
            >
              OK, Got It
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  if (!open || !mounted) return null;

  const choose = (choice: 'allow' | 'skip') => {
    setOpen(false);
    resolveLocationPrompt(choice);
  };

  return createPortal(
    <div className="fixed inset-0 z-[230] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Account security location request">
      <div className="relative w-full max-w-md rounded-2xl border border-amber-400/40 bg-[#07193d] shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500" />
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-400/10 border border-emerald-400/30 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5" /> Account Security
            </span>
            <button type="button" onClick={() => choose('skip')} aria-label="Close" className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>

          <h3 className="mt-4 text-lg font-black text-white">Help Us Keep Your Account Secure</h3>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
            To protect your account and prevent unauthorized logins, SR Investment verifies the
            location of each signed-in device. If we ever see a login from an unfamiliar place,
            we can act quickly to keep your funds and personal information safe.
          </p>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
            Please allow location access so we can confirm it is really you signing in. Your
            location is used <strong className="text-white">only for account security</strong> and
            is never shared with third parties for marketing.
          </p>

          <button
            type="button"
            onClick={() => choose('allow')}
            className="mt-5 w-full py-3 rounded-xl bg-amber-400 text-slate-950 font-black text-sm hover:brightness-110 transition cursor-pointer flex items-center justify-center gap-2"
          >
            <MapPin className="w-4 h-4" /> Allow Location Access
          </button>
          <button
            type="button"
            onClick={() => choose('skip')}
            className="mt-2.5 w-full py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 font-bold text-sm hover:bg-white/10 transition cursor-pointer"
          >
            Not Now
          </button>
          <p className="mt-3.5 text-[11px] leading-relaxed text-slate-500 text-center">
            Your browser will ask for final permission in the next step. You can change this
            choice at any time in your browser settings.
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}
