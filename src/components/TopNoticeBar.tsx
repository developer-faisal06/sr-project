import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CalendarDays, Info, Megaphone, Radio, Sparkles, X } from 'lucide-react';

export default function TopNoticeBar({ settings }) {
  // Support both legacy notice fields and new SiteSettings requirements.
  // A holiday saved in Lock & Release appends its segment after the main
  // notice text (system_settings.holiday_notice), in the same marquee.
  const baseText = settings?.global_notice_text || settings?.notice_text || 'Institutional Gold & Commodity trading operates 24/5.';
  const holiday = String(settings?.holiday_notice || '').trim();
  const text = holiday ? `${baseText}  📅 ${holiday}` : baseText;
  const visible = settings?.global_notice_visible !== undefined
    ? settings.global_notice_visible
    : (settings?.notice_visible !== false);
  const style = settings?.global_notice_style || settings?.notice_theme || 'warning';

  const [open, setOpen] = useState(false);
  // Marquee phase split, measured from the real widths so the scroll
  // speed is CONSTANT (smooth): exiting covers the text's own width,
  // re-entering covers the bar's width — each phase gets its true
  // share of the cycle instead of a guessed percentage.
  const containerRef = useRef(null);
  const spanRef = useRef(null);
  const [exitPct, setExitPct] = useState(38);
  useEffect(() => {
    const measure = () => {
      const cw = containerRef.current?.clientWidth || 0;
      const sw = spanRef.current?.scrollWidth || 0;
      if (cw > 0 && sw > 0) setExitPct(Math.round((sw / (sw + cw)) * 1000) / 10);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [text]);

  // Popup: close on Escape + lock body scroll while it is open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open ]);

  if (!visible) return null;

  const getStyleConfig = (s) => {
    switch (s) {
      case 'danger':
      case 'crimson':
        return {
          bg: 'from-rose-950 via-red-900 to-rose-950 text-rose-100 border-rose-500/40 shadow-rose-950/50',
          badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
          badgeText: 'URGENT NOTICE',
          Icon: AlertCircle
        };
      case 'info':
      case 'cyan':
        return {
          bg: 'from-cyan-950 via-slate-900 to-blue-950 text-cyan-100 border-cyan-500/40 shadow-cyan-950/50',
          badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
          badgeText: 'MARKET ADVISORY',
          Icon: Info
        };
      case 'success':
      case 'emerald':
        return {
          bg: 'from-emerald-950 via-teal-900 to-emerald-950 text-emerald-100 border-emerald-500/40 shadow-emerald-950/50',
          badge: 'bg-emerald-400/20 text-emerald-300 border-emerald-500/40',
          badgeText: 'SYSTEM UPDATE',
          Icon: Sparkles
        };
      case 'warning':
      case 'gold':
      default:
        return {
          bg: 'from-amber-950/90 via-slate-900 to-yellow-950/90 text-amber-100 border-amber-500/40 shadow-amber-950/50',
          badge: 'bg-amber-400/20 text-amber-300 border-amber-500/40',
          badgeText: 'GLOBAL NOTICE',
          Icon: AlertTriangle
        };
    }
  };

  const config = getStyleConfig(style);
  // The badge/title is admin-controlled (Notice tab → system_settings
  // .notice_badge); the per-style label is only the fallback.
  const badgeText = String(settings?.notice_badge || '').trim() || config.badgeText;
  // ONE single line of text travels from one side to the other (no
  // duplicated copy). Speed is admin-controlled: notice_marquee_speed
  // is the seconds for one full cycle (0 = auto by text length).
  const speedSetting = Number(settings?.notice_marquee_speed || 0);
  const duration = speedSetting > 0 ? speedSetting : Math.max(16, Math.round(String(text).length * 0.35));

  return (
    // STRICTLY NON-STICKY: relative flow, scrolls out of view naturally.
    // The badge stays fixed; only the notice text moves (marquee). On mobile
    // the badge sits on its own row above the scrolling text. Clicking the
    // bar opens the full notice in a popup.
    <>
    <div
      onClick={() => setOpen(true)}
      title="Click to read the full notice"
      className={`relative z-30 w-full px-3 sm:px-6 py-2 sm:py-2.5 shadow-lg border-b bg-gradient-to-r flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 cursor-pointer ${config.bg}`}
    >
      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0 border self-center sm:self-auto ${config.badge}`}>
        {/* Attractive LIVE-style broadcast icon: a pulsing live dot
            plus the radio waves, then the style icon. */}
        <span className="relative flex w-2 h-2 shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-60" />
          <span className="relative inline-flex rounded-full w-2 h-2 bg-current" />
        </span>
        <Radio className="w-3.5 h-3.5 animate-pulse" />
        <span>{badgeText}</span>
      </span>
      {/* flex-none on mobile is load-bearing: in the column layout
          flex-1 sets flex-basis 0% on the HEIGHT axis, which beats
          h-5 and collapses this box to 0px tall — overflow-hidden
          then clips the absolutely-positioned text completely, so
          phones showed the badge with an empty strip. sm:flex-1
          restores the grow behaviour in the desktop row layout. */}
      <div ref={containerRef} className="relative flex-none sm:flex-1 min-w-0 w-full overflow-hidden h-5" role="marquee" aria-label={text}>
        <span
          ref={spanRef}
          className="sr-notice-marquee absolute top-0 left-0 whitespace-nowrap text-[11px] sm:text-xs font-bold text-slate-200 will-change-transform"
          style={{ animationDuration: `${duration}s` }}
        >
          {text}
        </span>
      </div>
      <Megaphone className="w-3.5 h-3.5 shrink-0 opacity-70 self-center hidden sm:block" />
      <style>{`
        /* Smooth single-direction loop at a constant speed: the text
           starts ON SCREEN at the left edge (visible the moment the
           site loads), slides out to the left, teleports off-screen
           right while invisible, then travels back in from the right
           and settles at the left edge — and repeats. The phase split
           is measured from the real widths, so both legs move at the
           same px/s. Mouse-over pauses the scroll. */
        @keyframes sr-notice-marquee {
          0% { left: 0; transform: translateX(0); }
          ${exitPct}% { left: 0; transform: translateX(-105%); }
          ${Math.min(99.9, exitPct + 0.1)}% { left: 100%; transform: translateX(0); }
          100% { left: 0; transform: translateX(0); }
        }
        .sr-notice-marquee { animation-name: sr-notice-marquee; animation-timing-function: linear; animation-iteration-count: infinite; }
        .sr-notice-marquee:hover { animation-play-state: paused; }
        @media (prefers-reduced-motion: reduce) { .sr-notice-marquee { animation: none; left: 0; transform: none; position: static; white-space: normal; } }
      `}</style>
    </div>

    {open && (
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="Full notice">
        <div className="relative w-full max-w-lg rounded-2xl border border-slate-600/60 bg-[#0b1526] shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
          <div className={`h-1.5 w-full bg-gradient-to-r ${config.bg}`} />
          <div className="p-5 sm:p-7">
            <div className="flex items-start justify-between gap-3 mb-4">
              <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 border ${config.badge}`}>
                <span className="relative flex w-2 h-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-60" />
                  <span className="relative inline-flex rounded-full w-2 h-2 bg-current" />
                </span>
                <Radio className="w-3.5 h-3.5" />
                <span>{badgeText}</span>
              </span>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close notice" className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>
            <h3 className="text-lg sm:text-xl font-black text-white mb-2 flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-amber-300" /> Official Notice
            </h3>
            <p className="text-sm sm:text-base leading-relaxed text-slate-200 whitespace-pre-wrap">{baseText}</p>
            {holiday && (
              <div className="mt-4 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3">
                <p className="text-[11px] font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5 mb-1">
                  <CalendarDays className="w-3.5 h-3.5" /> Holiday / Day Off
                </p>
                <p className="text-sm sm:text-base leading-relaxed text-cyan-100 whitespace-pre-wrap">{holiday}</p>
              </div>
            )}
            <p className="mt-5 text-[11px] text-slate-500">Tap outside this box or press Esc to close.</p>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
