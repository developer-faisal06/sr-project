import React from 'react';
import { AlertCircle, AlertTriangle, Info, Sparkles } from 'lucide-react';

export default function TopNoticeBar({ settings }) {
  // Support both legacy notice fields and new SiteSettings requirements.
  // A holiday saved in Lock & Release appends its segment after the main
  // notice text (system_settings.holiday_notice), in the same style.
  const baseText = settings?.global_notice_text || settings?.notice_text || 'Institutional Gold & Commodity trading operates 24/5.';
  const holiday = String(settings?.holiday_notice || '').trim();
  const text = holiday ? `${baseText}  📅 ${holiday}` : baseText;
  const visible = settings?.global_notice_visible !== undefined
    ? settings.global_notice_visible
    : (settings?.notice_visible !== false);
  const style = settings?.global_notice_style || settings?.notice_theme || 'warning';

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
          badge: 'bg-amber-400/20 text-amber-300 border-amber-400/40',
          badgeText: 'GLOBAL NOTICE',
          Icon: AlertTriangle
        };
    }
  };

  const config = getStyleConfig(style);
  const IconComponent = config.Icon;
  // The badge/title is admin-controlled (Notice tab → system_settings
  // .notice_badge); the per-style label is only the fallback.
  const badgeText = String(settings?.notice_badge || '').trim() || config.badgeText;
  // ONE single line of text travels from one side to the other (no
  // duplicated copy). Speed is admin-controlled: notice_marquee_speed
  // is the seconds for one full pass (0 = auto: roughly 0.45s per
  // character, never faster than 22s).
  const speedSetting = Number(settings?.notice_marquee_speed || 0);
  const duration = speedSetting > 0 ? speedSetting : Math.max(16, Math.round(String(text).length * 0.35));

  return (
    // STRICTLY NON-STICKY: relative flow, scrolls out of view naturally.
    // The badge stays fixed; only the notice text moves (marquee). On mobile
    // the badge sits on its own row above the scrolling text.
    <div className={`relative z-30 w-full px-3 sm:px-6 py-2 sm:py-2.5 shadow-lg border-b bg-gradient-to-r flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 ${config.bg}`}>
      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0 border self-center sm:self-auto ${config.badge}`}>
        <IconComponent className="w-3 h-3 animate-pulse" />
        <span>{badgeText}</span>
      </span>
      {/* flex-none on mobile is load-bearing: in the column layout
          flex-1 sets flex-basis 0% on the HEIGHT axis, which beats
          h-5 and collapses this box to 0px tall — overflow-hidden
          then clips the absolutely-positioned text completely, so
          phones showed the badge with an empty strip. sm:flex-1
          restores the grow behaviour in the desktop row layout. */}
      <div className="relative flex-none sm:flex-1 min-w-0 w-full overflow-hidden h-5" role="marquee" aria-label={text}>
        <span
          className="sr-notice-marquee absolute top-0 left-0 whitespace-nowrap text-[11px] sm:text-xs font-bold text-slate-200 will-change-transform"
          style={{ animationDuration: `${duration}s` }}
        >
          {text}
        </span>
      </div>
      <style>{`
        /* The text starts ON SCREEN at the left edge (visible the moment
           the site loads — no empty bar), slides out to the left,
           teleports off-screen right while invisible, then travels
           back in and settles at the left edge. One single copy,
           always moving, never pausing on hover/touch. */
        @keyframes sr-notice-marquee {
          0% { left: 0; transform: translateX(0); }
          38% { left: 0; transform: translateX(-105%); }
          39% { left: 100%; transform: translateX(0); }
          100% { left: 0; transform: translateX(0); }
        }
        .sr-notice-marquee { animation-name: sr-notice-marquee; animation-timing-function: linear; animation-iteration-count: infinite; }
        @media (prefers-reduced-motion: reduce) { .sr-notice-marquee { animation: none; left: 0; transform: none; position: static; white-space: normal; } }
      `}</style>
    </div>
  );
}
