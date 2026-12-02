import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, BarChart3, Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';

// Fix R7.4: this panel previously displayed invented gold/silver
// trading exposure ($240,500 "open long volume", "85% hedged", etc.).
// It now shows the platform's REAL liability, computed from the
// database: what the company actually owes its users.
export default function ExposureMonitor() {
  const [stats, setStats] = useState<any>(null);
  const [error, setError] = useState('');
  const [slow, setSlow] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const slowTimer = setTimeout(() => { if (mounted.current) setSlow(true); }, 6000);
    (async () => {
      try {
        const [profiles, withdrawals, locks] = await Promise.all([
          supabase.from('profiles').select('active_capital, locked_balance, withdrawable_balance, total_profit').eq('role', 'user'),
          supabase.from('withdrawals').select('amount, status').eq('status', 'Pending'),
          supabase.from('referral_commission_locks').select('commission_amount').eq('status', 'LOCKED')
        ]);
        // Check every leg: previously only profiles.error was checked, so a
        // failed withdrawals/locks query silently rendered wrong totals.
        if (profiles.error) throw profiles.error;
        if (withdrawals.error) throw withdrawals.error;
        if (locks.error) throw locks.error;
        const sum = (rows: any[] = [], key: string) => (rows || []).reduce((a, r) => a + Number(r?.[key] || 0), 0);
        if (!mounted.current) return;
        setStats({
          activeCapital: sum(profiles.data, 'active_capital'),
          locked: sum(profiles.data, 'locked_balance'),
          withdrawable: sum(profiles.data, 'withdrawable_balance'),
          totalProfit: sum(profiles.data, 'total_profit'),
          pendingWithdrawals: sum(withdrawals.data || [], 'amount'),
          pendingCount: (withdrawals.data || []).length,
          lockedReferral: sum(locks.data || [], 'commission_amount')
        });
      } catch (e: any) {
        if (mounted.current) setError(e?.message || 'Could not load exposure data.');
      }
    })();
    return () => {
      mounted.current = false;
      clearTimeout(slowTimer);
    };
  }, []);

  const fmt = (n: number) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  if (error) return <div className="bg-[#071738] border border-red-500/40 rounded-2xl p-6 text-red-300 text-sm">Commodity Exposure could not be loaded: {error}</div>;
  if (!stats) return (
    <div className="bg-[#071738] border border-[#173b7d] rounded-2xl p-6 space-y-2">
      <p className="text-slate-200 text-sm font-bold flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
        Commodity Exposure — loading real exposure data…
      </p>
      {slow && <p className="text-slate-400 text-xs">Still loading — the database is taking longer than usual. Check your connection; the figures appear here as soon as they arrive.</p>}
    </div>
  );

  const cards = [
    { label: 'Active Capital (user principal at work)', value: stats.activeCapital },
    { label: 'Total Locked Balance (deposits + profit + referral)', value: stats.locked },
    { label: 'Withdrawable Now (immediate liability)', value: stats.withdrawable },
    { label: 'Total Profit Credited to Users', value: stats.totalProfit },
    { label: `Pending Withdrawals (${stats.pendingCount} requests)`, value: stats.pendingWithdrawals },
    { label: 'Locked Referral Commissions', value: stats.lockedReferral }
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-black text-white">Commodity Exposure</h2>
        <p className="text-xs text-slate-400 mt-1">Live platform liability and exposure, computed from real account data.</p>
      </div>
      <div className="flex items-center gap-2 text-white font-black">
        <BarChart3 className="w-5 h-5 text-amber-400" />
        Platform Liability — Real Database Figures
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="bg-[#071738] border border-amber-400/30 rounded-2xl p-5 shadow-xl">
            <span className="text-[11px] text-slate-400 font-bold block">{c.label}</span>
            <span className="text-xl font-black text-amber-300 mt-1 block">{fmt(c.value)}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-400 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-emerald-400" />
        These numbers are computed live from user accounts. SR Investment does not publish trading-exposure figures it cannot verify.
      </p>
    </div>
  );
}
