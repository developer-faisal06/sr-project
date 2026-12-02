import React from 'react';
import { Users, Share2 } from 'lucide-react';

export default function ReferralCard({ rates, onCopyReferral }: any) {
  const r = (rates || {}) as any;
  const lvl1 = r?.lvl1_commission ?? r?.lvl1 ?? 15;
  const lvl2 = r?.lvl2_commission ?? r?.lvl2 ?? 10;
  const lvl3 = r?.lvl3_commission ?? r?.lvl3 ?? 5;
  const lvl4 = r?.lvl4_commission ?? r?.lvl4 ?? 1;

  // Donut segments are proportional to the live rates above.
  const levels = [
    { label: '1st Level', rate: lvl1, color: '#a855f7', text: 'text-purple-600' },
    { label: '2nd Level', rate: lvl2, color: '#3b82f6', text: 'text-blue-600' },
    { label: '3rd Level', rate: lvl3, color: '#14b8a6', text: 'text-teal-600' },
    { label: '4th Level', rate: lvl4, color: '#f59e0b', text: 'text-amber-500' },
  ];
  const total = levels.reduce((sum, l) => sum + (Number(l.rate) || 0), 0);
  const totalLabel = Number(total.toFixed(2));
  let acc = 0;
  const donutStops = levels
    .map((l) => {
      const share = total > 0 ? ((Number(l.rate) || 0) / total) * 100 : 0;
      const start = acc;
      acc += share;
      return `${l.color} ${start}% ${acc}%`;
    })
    .join(', ');
  const donutBg = `conic-gradient(${donutStops})`;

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

          {/* Donut Chart (Design 6) — desktop side-by-side, mobile stacked */}
          <div className="flex flex-col sm:flex-row items-center gap-5 sm:gap-6 py-1 sm:py-2 w-full max-w-md mx-auto">
            {/* Donut */}
            <div
              className="w-40 h-40 sm:w-44 sm:h-44 rounded-full flex items-center justify-center shrink-0 shadow-lg"
              style={{ background: donutBg }}
              role="img"
              aria-label={`Referral commission total ${totalLabel}% across 4 levels`}
            >
              <div className="w-[62%] h-[62%] rounded-full bg-white flex flex-col items-center justify-center shadow-inner">
                <span className="text-2xl sm:text-3xl font-black text-slate-800 leading-none">{totalLabel}%</span>
                <span className="text-[9px] sm:text-[10px] font-bold tracking-widest text-slate-500 mt-1">TOTAL EARN</span>
              </div>
            </div>

            {/* Legend */}
            <div className="flex-1 w-full space-y-2.5 text-left">
              {levels.map((l) => (
                <div key={l.label} className="flex items-center gap-2.5">
                  <span className="w-3 h-3 rounded-[4px] shrink-0" style={{ background: l.color }} />
                  <span className="text-xs sm:text-sm font-semibold text-slate-700">{l.label}</span>
                  <span className="ml-auto text-right leading-tight">
                    <span className={`block text-sm sm:text-base font-black ${l.text}`}>{l.rate}%</span>
                    <span className="block text-[10px] text-slate-400 font-semibold">
                      ${Number(((Number(l.rate) || 0) * 10).toFixed(2))} / $1,000
                    </span>
                  </span>
                </div>
              ))}
            </div>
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


