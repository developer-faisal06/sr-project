import React, { useState, useEffect } from 'react';
import { RefreshCw, TrendingUp, Timer } from 'lucide-react';
import { fetchDailyProfitLogs, creditDailyProfitsAdmin, processEmailQueue } from '../../services/api';
import { notifySuccess, notifyError } from '../../lib/notify';
import { supabase } from '../../lib/supabaseClient';

// The profit engine runs at 00:05 Asia/Dhaka (18:05 UTC) via pg_cron and
// credits every Active investment on working days only (Fri/Sat weekend
// plus the holiday calendars) — mirroring public.is_working_day().
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

function dhakaNow() {
  return new Date(Date.now() + DHAKA_OFFSET_MS);
}

function isWorkingDayClient(dateUtcMs: number, holidays: Set<string>, recurringDow: Set<number>) {
  const d = new Date(dateUtcMs);
  const dow = d.getUTCDay();
  if (dow === 5 || dow === 6) return false;
  if (recurringDow.has(dow)) return false;
  const key = d.toISOString().slice(0, 10);
  if (holidays.has(key)) return false;
  return true;
}

// Next engine run: 00:05 Dhaka on the next working day.
function nextRunMs(holidays: Set<string>, recurringDow: Set<number>) {
  const nowDhaka = dhakaNow();
  let dayMs = Date.UTC(nowDhaka.getUTCFullYear(), nowDhaka.getUTCMonth(), nowDhaka.getUTCDate());
  const runTodayMs = dayMs + 5 * 60 * 1000; // 00:05 in "Dhaka wall-clock" ms space
  if (nowDhaka.getTime() >= runTodayMs) dayMs += 24 * 60 * 60 * 1000;
  for (let i = 0; i < 370; i++) {
    const candidate = dayMs + i * 24 * 60 * 60 * 1000;
    if (isWorkingDayClient(candidate, holidays, recurringDow)) {
      // Convert Dhaka wall-clock 00:05 back to a real UTC timestamp.
      return candidate + 5 * 60 * 1000 - DHAKA_OFFSET_MS;
    }
  }
  return Date.now();
}

function formatCountdown(ms: number) {
  if (ms <= 0) return 'due now';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `in ${d}d ${h}h ${m}m`;
  if (h > 0) return `in ${h}h ${m}m ${sec}s`;
  return `in ${m}m ${sec}s`;
}

export default function DailyProfitLogs({ settings }: any) {
  const [logs, setLogs] = useState<any[]>([]);
  const [upcoming, setUpcoming] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [crediting, setCrediting] = useState(false);
  const [nextRun, setNextRun] = useState<number>(0);
  const [, setTick] = useState(0);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [logData, invRes, profRes, calRes, recRes] = await Promise.all([
        fetchDailyProfitLogs(150),
        supabase.from('active_investments').select('*').eq('status', 'Active').order('start_date', { ascending: true }),
        supabase.from('profiles').select('id, name, email'),
        supabase.from('working_day_calendars').select('holiday_date').eq('enabled', true),
        supabase.from('recurring_holidays').select('day_of_week').eq('enabled', true)
      ]);
      setLogs(logData);

      const holidays = new Set((calRes.data || []).map((r: any) => String(r.holiday_date).slice(0, 10)));
      const recurringDow = new Set((recRes.data || []).map((r: any) => Number(r.day_of_week)));
      setNextRun(nextRunMs(holidays, recurringDow));

      const nameMap: Record<string, string> = {};
      (profRes.data || []).forEach((p: any) => { nameMap[p.id] = p.name || p.email || p.id; });
      const rows = (invRes.data || []).filter((inv: any) => Number(inv.invested_amount) > 0).map((inv: any) => {
        const pct = Number(inv.roi_percent ?? (parseFloat(String(inv.monthly_roi || '0')) || 0));
        const monthly = Math.round(Number(inv.invested_amount) * pct) / 100;
        const daily = Math.round((monthly / 30) * 100) / 100;
        return {
          id: inv.id,
          user_id: inv.user_id,
          user_name: nameMap[inv.user_id] || inv.user_id,
          plan_id: inv.plan_id,
          capital: Number(inv.invested_amount),
          pct,
          daily
        };
      });
      setUpcoming(rows);
    } catch (e: any) {
      notifyError('Load Failed', e?.message || 'Could not fetch daily profit data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    const channel = supabase.channel(`admin-profit-logs-${Math.random().toString(36).slice(2, 9)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'daily_profit_logs' }, () => { loadAll(); })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  // Live countdown tick.
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const handleManualRun = async () => {
    setCrediting(true);
    try {
      const count = await creditDailyProfitsAdmin();
      await processEmailQueue().catch(() => {});
      notifySuccess('Profit Engine Run Complete', count > 0
        ? `${count} investment(s) credited at their own plan rates (working-day, /30 basis).`
        : 'No new credits were due (non-working day, or already credited today).');
      await loadAll();
    } catch (e: any) {
      notifyError('Credit Failed', e?.message || 'Could not run the daily profit engine.');
    } finally {
      setCrediting(false);
    }
  };

  const countdown = nextRun ? formatCountdown(nextRun - Date.now()) : '—';
  const nextRunLabel = nextRun
    ? new Date(nextRun).toLocaleString('en-US', { timeZone: 'Asia/Dhaka', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) + ' (Dhaka)'
    : '—';

  return (
    <div className="bg-[#071738] border-2 border-amber-400/40 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-6 text-xs text-slate-100 backdrop-blur-xl">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-amber-400/20">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-300 font-bold mb-1">
            <TrendingUp className="w-3.5 h-3.5" /> Automated Profit Ledger &amp; Auditing
          </div>
          <h3 className="text-xl font-black text-white">Daily Profit Logs (30 Working Days Basis)</h3>
          <p className="text-slate-400 mt-1">Each investment earns its own plan % (set in Plan Manager), credited automatically at 00:05 Dhaka on working days.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleManualRun}
            disabled={crediting}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-slate-950 font-black shadow-xl hover:brightness-110 transition cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${crediting ? 'animate-spin' : ''}`} />
            <span>{crediting ? 'Processing...' : 'Run Daily Profit Engine Now'}</span>
          </button>
        </div>
      </div>

      {/* Next scheduled credits */}
      <div className="rounded-2xl border border-cyan-400/30 bg-[#030a1a]/80 shadow-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-cyan-400/20 bg-[#081d48]">
          <span className="font-black text-cyan-300 uppercase tracking-wider flex items-center gap-2">
            <Timer className="w-4 h-4" /> Next Scheduled Credits
          </span>
          <span className="font-mono text-[11px] text-slate-300">
            Next engine run: <span className="text-white font-bold">{nextRunLabel}</span>
            <span className="ml-2 px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 font-bold">{countdown}</span>
          </span>
        </div>
        <div className="sr-table-wrap">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-slate-400 uppercase tracking-wider text-[10px] border-b border-[#1b3f8a]">
                <th className="py-2.5 px-4 font-black">Investor</th>
                <th className="py-2.5 px-4 font-black">Plan</th>
                <th className="py-2.5 px-4 font-black">Active Capital</th>
                <th className="py-2.5 px-4 font-black">Plan Rate</th>
                <th className="py-2.5 px-4 font-black">Next Credit</th>
                <th className="py-2.5 px-4 font-black text-right">Countdown</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1b3f8a]/50">
              {upcoming.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500 font-semibold">No active investments are scheduled for profit credits.</td>
                </tr>
              ) : (
                upcoming.map((row) => (
                  <tr key={row.id} className="hover:bg-[#0c265e]/40 transition-colors">
                    <td className="py-2.5 px-4 font-bold text-white">{row.user_name} <span className="text-[10px] text-slate-500 font-mono font-normal">({row.user_id})</span></td>
                    <td className="py-2.5 px-4 text-slate-300 capitalize">{row.plan_id || '—'}</td>
                    <td className="py-2.5 px-4 font-extrabold text-slate-200">${row.capital.toLocaleString()}</td>
                    <td className="py-2.5 px-4 font-bold text-cyan-300">{row.pct}% / month</td>
                    <td className="py-2.5 px-4 font-black text-emerald-400">+${row.daily.toFixed(2)}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-[11px] text-cyan-200">{countdown}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Credit history */}
      <div className="sr-table-wrap rounded-2xl border border-[#1b3f8a] bg-[#030a1a]/80 shadow-xl">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#081d48] border-b border-[#1b3f8a] text-slate-300 uppercase tracking-wider text-[11px]">
              <th className="py-3.5 px-4 font-black">LOG ID</th>
              <th className="py-3.5 px-4 font-black">TRADER NAME</th>
              <th className="py-3.5 px-4 font-black">ACTIVE CAPITAL</th>
              <th className="py-3.5 px-4 font-black">MONTHLY ROI</th>
              <th className="py-3.5 px-4 font-black">DAILY PROFIT CREDITED</th>
              <th className="py-3.5 px-4 font-black text-right">CREDITED TIMESTAMP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1b3f8a]/50">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">Loading daily profit audit records...</td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">No profit logs found yet. Credits appear here after the next working-day engine run.</td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="hover:bg-[#0c265e]/40 transition-colors">
                  <td className="py-3 px-4 font-mono text-amber-300 font-bold">#{log.id}</td>
                  <td className="py-3 px-4 font-black text-white">{log.user_name} <span className="text-[10px] text-slate-400 font-mono font-normal">({log.user_id})</span></td>
                  <td className="py-3 px-4 font-extrabold text-slate-200">${Number(log.active_capital || 0).toLocaleString()}</td>
                  <td className="py-3 px-4 font-bold text-cyan-300">{log.monthly_roi_percent}%</td>
                  <td className="py-3 px-4 font-black text-emerald-400">+${Number(log.daily_profit_amount || 0).toFixed(2)}</td>
                  <td className="py-3 px-4 text-right text-slate-300 font-mono text-[11px]">
                    {new Date(log.credited_at || Date.now()).toLocaleString()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
