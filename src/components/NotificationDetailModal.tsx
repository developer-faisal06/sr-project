import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Clock, X } from 'lucide-react';

const ICONS: Record<string, string> = { SUPPORT: '💬', TICKET: '🎫', DEPOSIT: '💳', WITHDRAWAL: '💸', INVESTMENT: '📈', INBOX: '✉️', ACCOUNT: '👤', KYC: '🪪', SYSTEM: '🔔', REFERRAL: '👥' };

// Full-notification popup: shows one notification completely — title,
// full message and time — when a user taps it in the bell dropdown or
// in the Notifications tab.
export default function NotificationDetailModal({ item, onClose, onAction, actionLabel = 'Open related page', actionNeedsRelated = true }: any) {
  // Rendered through a portal at body level: inside the sticky
  // dashboard header the popup would otherwise be trapped in the
  // header's stacking context and clipped/misplaced on mobile.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  if (!item || !mounted) return null;
  const category = String(item.category || 'SYSTEM').toUpperCase();

  return createPortal(
    <div className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" aria-label="Notification details">
      <div className="relative w-full max-w-md rounded-2xl border border-amber-400/40 bg-[#07193d] shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500" />
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3 mb-3">
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-300 text-[10px] font-black uppercase tracking-wider">
              <span className="text-sm leading-none">{ICONS[category] || ICONS.SYSTEM}</span> {category}
            </span>
            <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
          <h3 className="text-base sm:text-lg font-black text-white flex items-start gap-2">
            <Bell className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <span className="break-words">{item.title}</span>
          </h3>
          <p className="mt-3 text-sm leading-relaxed text-slate-200 whitespace-pre-wrap break-words">{item.message}</p>
          <p className="mt-4 text-[11px] text-slate-500 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            {item.created_at ? new Date(item.created_at).toLocaleString() : ''}
            {item.recipient_type === 'ALL' ? ' · Sent to all users' : ''}
          </p>
          {onAction && (!actionNeedsRelated || item.related_type) && (
            <button type="button" onClick={() => { onAction(item); onClose?.(); }} className="mt-5 w-full py-2.5 rounded-xl bg-amber-400 text-slate-950 font-black text-sm hover:brightness-110 transition cursor-pointer">
              {actionLabel}
            </button>
          )}
        </div>
      </div>
    </div>, document.body
  );
}
