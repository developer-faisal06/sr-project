import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BellRing, X } from 'lucide-react';
import { resolvePushPrompt } from '../lib/pushClient';

// One-time, honest in-app card shown after login (guests never see
// it). It explains exactly what enabling does; tapping "Enable
// Notifications" then triggers the browser's own permission dialog —
// that dialog is the final consent step and cannot be altered.
// Dismissal is persisted by pushClient so the card never nags.
export default function PushNotificationPrompt() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener('sr:push-prompt', show);
    return () => window.removeEventListener('sr:push-prompt', show);
  }, []);

  if (!open || !mounted) return null;

  const choose = (choice: 'enable' | 'skip') => {
    setOpen(false);
    resolvePushPrompt(choice);
  };

  return createPortal(
    <div className="fixed inset-0 z-[225] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Enable push notifications">
      <div className="relative w-full max-w-md rounded-2xl border border-amber-400/40 bg-[#07193d] shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500" />
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-400/10 border border-emerald-400/30 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
              <BellRing className="w-3.5 h-3.5" /> Stay Updated
            </span>
            <button type="button" onClick={() => choose('skip')} aria-label="Close" className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>

          <h3 className="mt-4 text-lg font-black text-white">Get Instant Alerts on This Device</h3>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
            Enable notifications and we will send you a push alert — just like an app —
            whenever something important happens on your account: a deposit or withdrawal
            decision, your daily profit, a referral commission, or an important announcement.
          </p>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
            Alerts arrive <strong className="text-white">even when this site is closed</strong>.
            You can turn them off at any time in your browser settings.
          </p>

          <button
            type="button"
            onClick={() => choose('enable')}
            className="mt-5 w-full py-3 rounded-xl bg-amber-400 text-slate-950 font-black text-sm hover:brightness-110 transition cursor-pointer flex items-center justify-center gap-2"
          >
            <BellRing className="w-4 h-4" /> Enable Notifications
          </button>
          <button
            type="button"
            onClick={() => choose('skip')}
            className="mt-2.5 w-full py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 font-bold text-sm hover:bg-white/10 transition cursor-pointer"
          >
            Not Now
          </button>
          <p className="mt-3.5 text-[11px] leading-relaxed text-slate-500 text-center">
            Your browser will ask for final permission in the next step.
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}
