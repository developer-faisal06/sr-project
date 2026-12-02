import React from 'react';
import { Users, User, Share2 } from 'lucide-react';

export default function ReferralCard({ rates, onCopyReferral }: any) {
  const r = (rates || {}) as any;
  const lvl1 = r?.lvl1_commission ?? r?.lvl1 ?? 15;
  const lvl2 = r?.lvl2_commission ?? r?.lvl2 ?? 10;
  const lvl3 = r?.lvl3_commission ?? r?.lvl3 ?? 5;
  const lvl4 = r?.lvl4_commission ?? r?.lvl4 ?? 1;

  // Tier Cards (Design 8) — rates come from the live DB settings object
  // passed in via the `rates` prop, so admin changes show here in realtime.
  const levels = [
    { label: '1st Level', note: 'Direct', rate: lvl1, color: '#a855f7', border: 'border-purple-500', text: 'text-purple-600', top: true },
    { label: '2nd Level', note: 'Indirect', rate: lvl2, color: '#3b82f6', border: 'border-blue-300', text: 'text-blue-600', top: false },
    { label: '3rd Level', note: 'Network', rate: lvl3, color: '#14b8a6', border: 'border-teal-300', text: 'text-teal-600', top: false },
    { label: '4th Level', note: 'Extended', rate: lvl4, color: '#f59e0b', border: 'border-amber-300', text: 'text-amber-500', top: false },
  ];

  return (
    <div id="referral" className="h-full bg-[#071738] border-2 border-amber-400/40 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col justify-between">
      {/* Box Header */}
      <div className="flex items-center space-x-2.5 pb-4">
        <div className="w-7 h-7 rounded-lg bg-amber-400/20 flex items-center justify-center text-amber-300">
          <Users className="w-4 h-4 text-amber-400" />
        </div>
        <h3 className="text-lg font-black text-white tracking-wide">Referral Commission</h3>
      </div>

      {/* Inside White Card */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-lg text-center flex-1 flex flex-col justify-between">

        <div className="w-full">
          <h4 className="text-sm sm:text-base font-black text-slate-800 mb-3 sm:mb-4">
            Invite Your Friends &amp; Earn More!
          </h4>

          {/* Tier Cards (Design 8) — mobile 2×2 grid, desktop 4 across */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-2 w-full">
            {levels.map((l) => (
              <div
                key={l.label}
                className={`relative bg-white border-2 ${l.border} rounded-2xl px-2 py-4 text-center shadow-sm`}
              >
                {l.top && (
                  <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-purple-500 text-white text-[9px] font-black px-2.5 py-0.5 rounded-full whitespace-nowrap shadow">
                    ★ TOP
                  </span>
                )}
                <User className="w-5 h-5 mx-auto" style={{ color: l.color }} />
                <div className={`text-2xl sm:text-[26px] font-black leading-tight mt-1 ${l.text}`}>
                  {l.rate}%
                </div>
                <div className="text-[11px] sm:text-xs font-extrabold text-slate-800">{l.label}</div>
                <div className="text-[10px] text-slate-400 font-semibold leading-snug">
                  {l.note}
                  <br />
                  ${Number(((Number(l.rate) || 0) * 10).toFixed(2))} / $1k
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Banner Button */}
        <div className="pt-3 sm:pt-4 w-full">
          <button
            type="button"
            onClick={onCopyReferral}
            className="w-full py-2.5 sm:py-3 rounded-full bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wide shadow-md hover:shadow-lg active:scale-98 transition-all flex items-center justify-center space-x-2 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>Get Commission from Your Referrals</span>
          </button>
        </div>

      </div>
    </div>
  );
}
