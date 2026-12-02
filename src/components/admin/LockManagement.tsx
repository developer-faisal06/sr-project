// @ts-nocheck
import React, { useEffect, useMemo, useState } from 'react';
import { LockKeyhole, Plus, RefreshCw, Unlock, CalendarDays, Trash2, Save, Megaphone, ShieldAlert, Clock, ChevronLeft, ChevronRight, ChevronDown, X } from 'lucide-react';
import { createManualWithdrawalLock, fetchAllWithdrawalLocks, releaseWithdrawalLock, fetchHolidays, createHolidaysWithNotification, deleteHoliday, updateSiteSettings } from '../../services/api';
import { notifyError, notifySuccess, notifyWarning } from '../../lib/notify';
import { inAppPrompt } from '../InAppPrompt';

// ---------------------------------------------------------------------------
// Date helpers. All dates are 'YYYY-MM-DD' strings; day-of-week uses the
// same numbering as Postgres extract(dow) and JS getDay (0=Sunday..6=
// Saturday). The working-day rule mirrors the database exactly:
// weekend = Friday + Saturday, minus dated day-offs, minus recurring
// weekly day-offs.
// ---------------------------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
const ymdOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const todayYmd = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
const parseYmd = (s) => { const [y, m, d] = String(s).split('-').map(Number); return { y, m: m - 1, d }; };
const addDaysYmd = (s, n) => { const { y, m, d } = parseYmd(s); const dt = new Date(Date.UTC(y, m, d + n)); return ymdOf(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()); };
const dowOfYmd = (s) => { const { y, m, d } = parseYmd(s); return new Date(Date.UTC(y, m, d)).getUTCDay(); };
const isWeekendStr = (s) => { const dow = dowOfYmd(s); return dow === 5 || dow === 6; };
const isWorkingDayStr = (s, datedSet, recurringSet) => !isWeekendStr(s) && !recurringSet.has(dowOfYmd(s)) && !datedSet.has(s);
const countWorkingDays = (start, end, datedSet, recurringSet) => {
  if (!start || !end || end <= start) return 0;
  let c = 0; let cur = start;
  while (cur < end) { cur = addDaysYmd(cur, 1); if (isWorkingDayStr(cur, datedSet, recurringSet)) c++; }
  return c;
};
const fmtDate = (s) => {
  if (!s) return '—';
  try { const { y, m, d } = parseYmd(String(s).slice(0, 10)); return new Date(Date.UTC(y, m, d)).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }); } catch { return String(s); }
};
const fmtDateShort = (s) => {
  if (!s) return '—';
  try { const { y, m, d } = parseYmd(String(s).slice(0, 10)); return new Date(Date.UTC(y, m, d)).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit', timeZone: 'UTC' }); } catch { return String(s); }
};
const money = (n) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function LockManagement({ users = [], settings = {}, onSaveSettings }: any) {
  const [locks, setLocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [holidays, setHolidays] = useState([]);

  // Working-Day Lock Policy
  const [depositLockDays, setDepositLockDays] = useState(settings?.deposit_lock_working_days ?? 30);
  const [referralLockDays, setReferralLockDays] = useState(settings?.referral_lock_working_days ?? 45);
  const [lockPolicyEnabled, setLockPolicyEnabled] = useState(settings?.lock_policy_enabled !== false);
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Day-off calendar
  const nowParts = parseYmd(todayYmd());
  const [calCursor, setCalCursor] = useState({ y: nowParts.y, m: nowParts.m });
  const [selectedDates, setSelectedDates] = useState(new Set());
  const [selectedWeekdays, setSelectedWeekdays] = useState(new Set());
  const [holidayTitle, setHolidayTitle] = useState('');
  const [holidayMessage, setHolidayMessage] = useState('');
  const [savingHoliday, setSavingHoliday] = useState(false);
  const [savingWeekdays, setSavingWeekdays] = useState(false);

  // Notice & warning settings (kept, collapsed — managed here via RPC)
  const [showNotice, setShowNotice] = useState(false);
  const [settingsForm, setSettingsForm] = useState({
    global_notice_text: (settings as any).global_notice_text || '',
    global_notice_visible: (settings as any).global_notice_visible !== false,
    global_notice_style: (settings as any).global_notice_style || 'warning',
    withdraw_warning_text: (settings as any).withdraw_warning_text || '',
    invest_warning_text: (settings as any).invest_warning_text || ''
  });
  const [form, setForm] = useState({ userId: '', lockType: 'MANUAL_HOLD', amount: '', days: 30, reason: '' });

  const load = async () => {
    setLoading(true);
    try { setLocks(await fetchAllWithdrawalLocks()); }
    catch (error) { notifyError('Lock Load Failed', error?.message || 'Could not load lock records.'); }
    finally { setLoading(false); }
  };
  const loadHolidays = async () => {
    try { setHolidays(await fetchHolidays()); }
    catch (error) { notifyError('Holiday Load Failed', error?.message || 'Could not load holidays.'); }
  };
  useEffect(() => { load(); loadHolidays(); }, []);

  useEffect(() => {
    if (settings) {
      setDepositLockDays(settings?.deposit_lock_working_days ?? 30);
      setReferralLockDays(settings?.referral_lock_working_days ?? 45);
      setLockPolicyEnabled(settings?.lock_policy_enabled !== false);
      setSettingsForm((prev) => ({
        ...prev,
        global_notice_text: (settings as any).global_notice_text ?? prev.global_notice_text,
        global_notice_visible: (settings as any).global_notice_visible !== false,
        global_notice_style: (settings as any).global_notice_style || prev.global_notice_style,
        withdraw_warning_text: (settings as any).withdraw_warning_text ?? prev.withdraw_warning_text,
        invest_warning_text: (settings as any).invest_warning_text ?? prev.invest_warning_text
      }));
    }
  }, [settings]);

  const datedSet = useMemo(() => new Set(holidays.filter((h) => h.kind === 'DATED').map((h) => h.date)), [holidays]);
  const recurringSet = useMemo(() => new Set(holidays.filter((h) => h.kind === 'RECURRING').map((h) => Number(h.day_of_week))), [holidays]);
  const datedHolidays = useMemo(() => holidays.filter((h) => h.kind === 'DATED').sort((a, b) => String(a.date).localeCompare(String(b.date))), [holidays]);
  const recurringHolidays = useMemo(() => holidays.filter((h) => h.kind === 'RECURRING').sort((a, b) => Number(a.day_of_week) - Number(b.day_of_week)), [holidays]);

  const today = todayYmd();
  const activeLocks = locks.filter((l) => !['RELEASED', 'CANCELLED'].includes(l.status));
  const totalLocked = activeLocks.reduce((acc, l) => acc + Number(l.principal_amount || 0) + Number(l.profit_amount || 0) + Number(l.referral_amount || 0), 0);
  const nextUnlock = activeLocks.map((l) => l.unlock_date).filter(Boolean).sort()[0];

  const update = (key, value) => setForm((previous) => ({ ...previous, [key]: value }));
  const updateSetting = (key, value) => setSettingsForm((previous) => ({ ...previous, [key]: value }));

  const handleSaveLockPolicy = async (e) => {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      if (onSaveSettings) {
        await onSaveSettings({
          deposit_lock_working_days: Number(depositLockDays),
          referral_lock_working_days: Number(referralLockDays),
          lock_policy_enabled: lockPolicyEnabled
        });
      }
      notifySuccess('Policy Saved', 'Lock policy saved to the database — new approvals will use these working-day counts.');
    } catch (err) {
      notifyError('Policy Save Failed', err?.message || 'Could not update lock policy.');
    } finally { setSavingPolicy(false); }
  };

  const toggleDate = (dateStr) => {
    setSelectedDates((prev) => {
      const next = new Set(prev);
      if (next.has(dateStr)) next.delete(dateStr); else next.add(dateStr);
      return next;
    });
  };
  const toggleWeekday = (dow) => {
    setSelectedWeekdays((prev) => {
      const next = new Set(prev);
      if (next.has(dow)) next.delete(dow); else next.add(dow);
      return next;
    });
  };

  const saveDatedHolidays = async () => {
    const dates = [...selectedDates].sort();
    if (!dates.length) { notifyWarning('No Dates Selected', 'Tap one or more dates on the calendar first.'); return; }
    setSavingHoliday(true);
    try {
      await createHolidaysWithNotification({ dates, isRecurring: false, title: holidayTitle.trim() || 'Day Off', notificationMessage: holidayMessage });
      await loadHolidays();
      setSelectedDates(new Set());
      setHolidayTitle(''); setHolidayMessage('');
      notifySuccess('Day-Offs Saved', `${dates.length} date(s) saved to the database. Profit and lock counting now skip them.`);
    } catch (error) { notifyError('Day-Off Save Failed', error?.message || 'Could not save day-offs.'); }
    finally { setSavingHoliday(false); }
  };

  const saveWeekdayHolidays = async () => {
    const dows = [...selectedWeekdays].filter((d) => !recurringSet.has(d));
    if (!dows.length) { notifyWarning('Nothing New', 'Pick a weekday that is not already a weekly day-off.'); return; }
    setSavingWeekdays(true);
    try {
      for (const dow of dows) {
        await createHolidaysWithNotification({ dates: [], isRecurring: true, dayOfWeek: dow, title: holidayTitle.trim() || 'Weekly Day Off', notificationMessage: '' });
      }
      await loadHolidays();
      setSelectedWeekdays(new Set());
      notifySuccess('Weekly Day-Offs Saved', dows.map((d) => WEEKDAYS[d]).join(', ') + ' will be off every week.');
    } catch (error) { notifyError('Weekly Day-Off Failed', error?.message || 'Could not save weekly day-offs.'); }
    finally { setSavingWeekdays(false); }
  };

  const removeHoliday = async (holiday) => {
    try {
      await deleteHoliday(holiday.id, holiday.kind);
      await loadHolidays();
      notifySuccess('Day-Off Removed', 'The day-off was removed from the working-day calendar.');
    } catch (error) { notifyError('Remove Failed', error?.message || 'Could not remove the day-off.'); }
  };

  const saveSettings = async (event) => {
    event.preventDefault();
    try {
      await updateSiteSettings(settingsForm);
      notifySuccess('Settings Saved', 'Notice and warning settings saved to the database.');
    } catch (error) { notifyError('Settings Save Failed', error?.message || 'Could not update settings.'); }
  };

  const create = async (event) => {
    event.preventDefault();
    if (!form.userId || !form.amount || (form.days as any) === '' || form.reason.trim().length < 3) {
      notifyWarning('Required Fields', 'Select a user, enter amount/days, and provide a reason.');
      return;
    }
    try {
      const created = await createManualWithdrawalLock(form);
      setLocks((rows) => [created, ...rows]);
      setForm({ userId: '', lockType: 'MANUAL_HOLD', amount: '', days: 30, reason: '' });
      setShowForm(false);
      notifySuccess('Lock Created', 'The manual lock was saved to the database.');
    } catch (error) { notifyError('Lock Creation Failed', error?.message || 'Could not create lock.'); }
  };

  const release = async (lock) => {
    const reason = await inAppPrompt({
      title: 'Release Lock',
      label: 'Enter a reason for releasing this lock (saved to the audit log). For deposit locks the funds move to the user\'s withdrawable balance immediately:',
      confirmText: 'Release Lock',
      multiline: true
    });
    if (!reason || reason.trim().length < 3) return;
    try {
      const updated = await releaseWithdrawalLock(lock.id, reason);
      setLocks((rows) => rows.map((row) => row.id === lock.id ? updated : row));
      notifySuccess('Lock Released', 'The lock was released and the release was saved to the audit log.');
    } catch (error) { notifyError('Release Failed', error?.message || 'Could not release lock.'); }
  };

  // Calendar grid for calCursor month (weeks start on Sunday).
  const firstOfMonth = ymdOf(calCursor.y, calCursor.m, 1);
  const startOffset = dowOfYmd(firstOfMonth);
  const daysInMonth = new Date(Date.UTC(calCursor.y, calCursor.m + 1, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(ymdOf(calCursor.y, calCursor.m, d));
  while (cells.length % 7 !== 0) cells.push(null);
  const moveMonth = (delta) => {
    setCalCursor((c) => {
      const total = c.y * 12 + c.m + delta;
      return { y: Math.floor(total / 12), m: total % 12 };
    });
  };

  const lockProgress = (lock) => {
    if (!lock.lock_start_date || !lock.lock_days) return null;
    const done = Math.min(countWorkingDays(lock.lock_start_date, today, datedSet, recurringSet), Number(lock.lock_days));
    return { done, total: Number(lock.lock_days), pct: Math.min(100, Math.round((done / Number(lock.lock_days)) * 100)), remaining: Math.max(0, Number(lock.lock_days) - done) };
  };

  const inputCls = 'w-full p-2.5 rounded-lg bg-[#071738] border border-[#173b7d] text-white outline-none focus:border-amber-400 text-base sm:text-xs';

  return (
    <div className='bg-[#071738] border border-[#173b7d] rounded-2xl p-3.5 sm:p-5 shadow-xl space-y-4 text-xs w-full min-w-0 overflow-hidden'>
      {/* Header + summary */}
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h3 className='text-base sm:text-lg font-black text-white flex items-center gap-2'>
            <LockKeyhole className='w-5 h-5 text-amber-400' /> Lock &amp; Release Management
          </h3>
          <p className='text-slate-400 mt-0.5'>Working-day locks, day-offs and releases — everything reads and writes the live database.</p>
        </div>
        <div className='flex gap-2'>
          <button onClick={() => { load(); loadHolidays(); }} className='px-3 py-2 rounded-lg border border-[#173b7d] text-slate-300 flex items-center gap-1 cursor-pointer hover:bg-slate-800 transition min-h-[40px]'>
            <RefreshCw className='w-3.5 h-3.5' />Refresh
          </button>
          <button onClick={() => setShowForm((value) => !value)} className='px-3 py-2 rounded-lg bg-amber-400 text-slate-950 font-black flex items-center gap-1 cursor-pointer hover:bg-amber-300 transition min-h-[40px]'>
            <Plus className='w-3.5 h-3.5' />Add Lock
          </button>
        </div>
      </div>
      <div className='grid grid-cols-3 gap-2 sm:gap-3'>
        <div className='rounded-xl bg-[#030a1a] border border-[#173b7d] px-2.5 sm:px-3 py-2.5 min-w-0'>
          <p className='text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-wide truncate'>Active locks</p>
          <p className='text-sm sm:text-lg font-black text-white truncate'>{activeLocks.length}</p>
        </div>
        <div className='rounded-xl bg-[#030a1a] border border-[#173b7d] px-2.5 sm:px-3 py-2.5 min-w-0'>
          <p className='text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-wide truncate'>Total locked</p>
          <p className='text-sm sm:text-lg font-black text-amber-300 truncate'>{money(totalLocked)}</p>
        </div>
        <div className='rounded-xl bg-[#030a1a] border border-[#173b7d] px-2.5 sm:px-3 py-2.5 min-w-0'>
          <p className='text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-wide truncate'>Next unlock</p>
          <p className='text-sm sm:text-lg font-black text-cyan-300 truncate'>{nextUnlock ? fmtDateShort(nextUnlock) : '—'}</p>
        </div>
      </div>

      {/* Lock policy */}
      <section className='rounded-2xl border border-amber-400/40 bg-[#030a1a] p-3.5 sm:p-4 space-y-3 min-w-0'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <h4 className='flex items-center gap-2 text-sm font-black text-amber-300'>
            <Clock className='w-4 h-4' /> Working-Day Lock Policy
          </h4>
          <span className='px-2.5 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-400/15 text-emerald-300 border border-emerald-400/30'>Live in database</span>
        </div>
        <form onSubmit={handleSaveLockPolicy} className='space-y-3'>
          <div className='grid grid-cols-1 min-[480px]:grid-cols-2 gap-3'>
            <div className='space-y-1 min-w-0'>
              <label className='text-[11px] font-bold text-slate-300 block'>Deposit &amp; profit lock (working days)</label>
              <input type='number' min='0' value={(depositLockDays ?? '')} onChange={(e) => setDepositLockDays(Number(e.target.value))} className={inputCls} required />
            </div>
            <div className='space-y-1 min-w-0'>
              <label className='text-[11px] font-bold text-slate-300 block'>Referral commission lock (working days)</label>
              <input type='number' min='0' value={(referralLockDays ?? '')} onChange={(e) => setReferralLockDays(Number(e.target.value))} className={inputCls} required />
            </div>
          </div>
          <div className='flex items-start gap-1.5'>
            <ShieldAlert className='w-3.5 h-3.5 text-emerald-400 shrink-0 mt-px' />
            <p className='text-[11px] leading-relaxed text-slate-400 flex-1 min-w-0'>
              Working days are <b className='text-slate-200'>Sunday–Thursday</b>. Weekend is <b className='text-slate-200'>Friday &amp; Saturday</b>, and the day-offs you set below are also skipped — for both daily profit and lock counting. A lock set for N working days unlocks exactly after N working days.
            </p>
          </div>
          <div className='flex flex-col sm:flex-row sm:items-center gap-3 pt-1'>
            <label className='flex items-start sm:items-center gap-2 text-[11px] font-bold text-slate-200 cursor-pointer flex-1 min-w-0'>
              <input type='checkbox' checked={lockPolicyEnabled} onChange={(e) => setLockPolicyEnabled(e.target.checked)} className='rounded accent-amber-400 w-4 h-4 shrink-0 mt-0.5 sm:mt-0' />
              <span>Automatic release when a lock matures (runs nightly). Turn off to release everything manually.</span>
            </label>
            <button type='submit' disabled={savingPolicy} className='px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 text-slate-950 font-black shadow-lg hover:brightness-110 transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap w-full sm:w-auto min-h-[44px]'>
              <Save className='w-3.5 h-3.5' />{savingPolicy ? 'Saving…' : 'Save Lock Policy'}
            </button>
          </div>
        </form>
      </section>

      {/* Day-off calendar */}
      <section className='rounded-2xl border border-cyan-500/30 bg-[#030a1a] p-3.5 sm:p-4 space-y-4 min-w-0'>
        <h4 className='flex items-center gap-2 text-sm font-black text-cyan-300'>
          <CalendarDays className='w-4 h-4' /> Day-Off Calendar (Holidays)
        </h4>
        <p className='text-[11px] text-slate-400 -mt-2'>Tap dates on the calendar to select <b className='text-slate-200'>multiple day-offs</b>, give them a title, then save — those exact dates become non-working days for profit and lock counting, straight from the database.</p>

        <div className='grid md:grid-cols-[minmax(0,1fr)_260px] gap-4'>
          {/* Calendar */}
          <div className='rounded-xl bg-[#071738] border border-[#173b7d] p-2.5 sm:p-3 min-w-0 w-full'>
            <div className='flex items-center justify-between mb-2'>
              <button type='button' onClick={() => moveMonth(-1)} className='p-2 rounded-lg border border-[#173b7d] text-slate-300 hover:bg-slate-800 cursor-pointer' aria-label='Previous month'><ChevronLeft className='w-4 h-4' /></button>
              <p className='text-sm font-black text-white'>{MONTHS[calCursor.m]} {calCursor.y}</p>
              <button type='button' onClick={() => moveMonth(1)} className='p-2 rounded-lg border border-[#173b7d] text-slate-300 hover:bg-slate-800 cursor-pointer' aria-label='Next month'><ChevronRight className='w-4 h-4' /></button>
            </div>
            <div className='grid grid-cols-7 gap-1 text-center text-[10px] font-black text-slate-500 uppercase'>
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <div key={d} className='py-1'>{d}</div>)}
            </div>
            <div className='grid grid-cols-7 gap-1'>
              {cells.map((dateStr, i) => {
                if (!dateStr) return <div key={'x' + i} />;
                const weekend = isWeekendStr(dateStr);
                const holiday = datedSet.has(dateStr);
                const weeklyOff = recurringSet.has(dowOfYmd(dateStr));
                const selected = selectedDates.has(dateStr);
                const isToday = dateStr === today;
                return (
                  <button
                    key={dateStr}
                    type='button'
                    onClick={() => toggleDate(dateStr)}
                    className={`relative rounded-lg py-1.5 sm:py-2 px-0 text-[11px] font-bold transition cursor-pointer min-h-[34px] sm:min-h-[38px] w-full ${
                      selected ? 'bg-cyan-400 text-slate-950' :
                      holiday ? 'bg-amber-400/90 text-slate-950' :
                      weekend || weeklyOff ? 'bg-slate-800/70 text-slate-500' :
                      'bg-[#0a2150] text-slate-200 hover:bg-[#10315f]'
                    } ${isToday && !selected ? 'ring-2 ring-cyan-300' : ''}`}
                  >
                    {Number(dateStr.slice(8))}
                    {(holiday || weeklyOff) && !selected && <span className='absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-amber-300' />}
                  </button>
                );
              })}
            </div>
            <div className='flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[10px] text-slate-400'>
              <span className='flex items-center gap-1'><span className='w-2.5 h-2.5 rounded bg-amber-400 inline-block' /> Day-off (saved)</span>
              <span className='flex items-center gap-1'><span className='w-2.5 h-2.5 rounded bg-cyan-400 inline-block' /> Selected</span>
              <span className='flex items-center gap-1'><span className='w-2.5 h-2.5 rounded bg-slate-700 inline-block' /> Weekend / weekly off</span>
              <span className='flex items-center gap-1'><span className='w-2.5 h-2.5 rounded ring-2 ring-cyan-300 inline-block' /> Today</span>
            </div>
          </div>

          {/* Selection + save */}
          <div className='space-y-3 min-w-0 w-full'>
            <div>
              <label className='text-[11px] font-bold text-slate-300 block mb-1'>Selected dates ({selectedDates.size})</label>
              <div className='flex flex-wrap gap-1.5 min-h-[34px] rounded-lg bg-[#071738] border border-[#173b7d] p-2'>
                {selectedDates.size === 0 && <span className='text-[11px] text-slate-500'>No dates selected yet — tap the calendar.</span>}
                {[...selectedDates].sort().map((d) => (
                  <span key={d} className='flex items-center gap-1 rounded-md bg-cyan-400/15 border border-cyan-400/40 text-cyan-200 px-2 py-1 text-[10px] font-bold'>
                    {fmtDate(d)}
                    <button type='button' onClick={() => toggleDate(d)} className='text-cyan-300 hover:text-white cursor-pointer'><X className='w-3 h-3' /></button>
                  </span>
                ))}
              </div>
            </div>
            <input placeholder='Day-off title (e.g. Eid Holiday)' value={holidayTitle} onChange={(e) => setHolidayTitle(e.target.value)} className={inputCls} />
            <input placeholder='Optional broadcast message to all users' value={holidayMessage} onChange={(e) => setHolidayMessage(e.target.value)} className={inputCls} />
            <button type='button' onClick={saveDatedHolidays} disabled={savingHoliday || selectedDates.size === 0} className='w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-black flex items-center justify-center gap-1.5 cursor-pointer hover:bg-cyan-400 transition disabled:opacity-50 min-h-[44px]'>
              <Megaphone className='w-3.5 h-3.5' />{savingHoliday ? 'Saving…' : `Save ${selectedDates.size || ''} Day-Off${selectedDates.size === 1 ? '' : 's'}`}
            </button>

            <div className='border-t border-slate-800 pt-3 space-y-2'>
              <label className='text-[11px] font-bold text-slate-300 block'>Weekly day-off (every week)</label>
              <div className='flex flex-wrap gap-1.5'>
                {WEEKDAYS.map((name, dow) => {
                  const already = recurringSet.has(dow);
                  const picked = selectedWeekdays.has(dow);
                  return (
                    <button key={dow} type='button' disabled={already} onClick={() => toggleWeekday(dow)}
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold border transition ${already ? 'bg-amber-400/15 border-amber-400/40 text-amber-300 cursor-default' : picked ? 'bg-cyan-400 border-cyan-400 text-slate-950 cursor-pointer' : 'bg-[#071738] border-[#173b7d] text-slate-300 cursor-pointer hover:border-cyan-400/50'}`}>
                      {name.slice(0, 3)}{already ? ' ✓' : ''}
                    </button>
                  );
                })}
              </div>
              <p className='text-[10px] text-slate-500'>Friday &amp; Saturday are already off every week (weekend) — you only need this for extra weekly offs, e.g. every Sunday.</p>
              <button type='button' onClick={saveWeekdayHolidays} disabled={savingWeekdays || selectedWeekdays.size === 0} className='w-full py-2 rounded-xl bg-slate-700 text-white font-black flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-600 transition disabled:opacity-50 min-h-[40px]'>
                <Save className='w-3.5 h-3.5' />{savingWeekdays ? 'Saving…' : 'Add Weekly Day-Off'}
              </button>
            </div>
          </div>
        </div>

        {/* Saved day-offs */}
        {(datedHolidays.length > 0 || recurringHolidays.length > 0) && (
          <div className='space-y-2'>
            <p className='text-[11px] font-bold text-slate-300'>Saved in database</p>
            <div className='flex flex-wrap gap-2'>
              {datedHolidays.map((h) => (
                <span key={'d' + h.id} className='flex items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1.5 text-[10px] text-amber-200 font-bold'>
                  {fmtDate(h.date)} · {h.title}
                  <button type='button' onClick={() => removeHoliday(h)} className='text-rose-300 hover:text-rose-100 cursor-pointer'><Trash2 className='w-3 h-3' /></button>
                </span>
              ))}
              {recurringHolidays.map((h) => (
                <span key={'r' + h.id} className='flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-[10px] text-slate-200 font-bold'>
                  Every {WEEKDAYS[Number(h.day_of_week)]} · {h.title}
                  <button type='button' onClick={() => removeHoliday(h)} className='text-rose-300 hover:text-rose-100 cursor-pointer'><Trash2 className='w-3 h-3' /></button>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Manual lock form */}
      {showForm && (
        <form onSubmit={create} className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 rounded-xl bg-[#030a1a] border border-amber-400/30'>
          <select value={form.userId} onChange={(e) => update('userId', e.target.value)} className={inputCls}>
            <option value=''>Select user</option>
            {users.filter((user) => user.role !== 'admin').map((user) => (
              <option key={user.id} value={user.id}>{user.name} — {user.id}</option>
            ))}
          </select>
          <select value={form.lockType} onChange={(e) => update('lockType', e.target.value)} className={inputCls}>
            <option value='MANUAL_HOLD'>Manual hold</option>
            <option value='RISK_HOLD'>Risk hold</option>
            <option value='PROFIT'>Profit</option>
            <option value='FIRST_DEPOSIT'>First deposit</option>
          </select>
          <input type='number' min='0.01' step='0.01' placeholder='Amount' value={(form.amount ?? '')} onChange={(e) => update('amount', e.target.value)} className={inputCls} />
          <input type='number' min='0' placeholder='Working days' value={(form.days ?? '')} onChange={(e) => update('days', e.target.value)} className={inputCls} />
          <input placeholder='Reason required' value={(form.reason ?? '')} onChange={(e) => update('reason', e.target.value)} className={inputCls} />
          <button className='sm:col-span-2 lg:col-span-5 py-2.5 rounded-lg bg-emerald-500 text-white font-black cursor-pointer hover:bg-emerald-400 transition min-h-[42px]'>Create audited lock</button>
        </form>
      )}

      {/* Locks list */}
      <section className='space-y-3'>
        <h4 className='text-sm font-black text-white px-1'>Lock Records {loading && <span className='text-amber-300 text-[11px] font-bold'>· loading…</span>}</h4>
        {!loading && locks.length === 0 && (
          <p className='p-6 text-center text-slate-500 rounded-xl border border-[#173b7d] bg-[#030a1a]'>No lock records in the database yet. Locks appear here automatically when a deposit is approved.</p>
        )}
        <div className='grid gap-3 lg:grid-cols-2'>
          {locks.map((lock) => {
            const closed = ['RELEASED', 'CANCELLED'].includes(lock.status);
            const prog = closed ? null : lockProgress(lock);
            const userName = users.find((user) => user.id === lock.user_id)?.name || lock.user_id;
            const due = !closed && lock.unlock_date && lock.unlock_date <= today;
            return (
              <div key={lock.id} className='rounded-xl bg-[#030a1a] border border-[#173b7d] p-3.5 space-y-2.5 min-w-0 w-full'>
                <div className='flex items-start justify-between gap-2'>
                  <div className='min-w-0'>
                    <p className='text-[13px] font-black text-white truncate'>{userName}</p>
                    <p className='text-[10px] text-slate-500'>{lock.lock_type} · #{lock.id}</p>
                  </div>
                  <span className={`px-2 py-1 rounded-full text-[10px] font-black shrink-0 ${lock.status === 'RELEASED' ? 'bg-emerald-500/15 text-emerald-300' : lock.status === 'CANCELLED' ? 'bg-slate-600/30 text-slate-400' : due ? 'bg-cyan-500/15 text-cyan-300' : 'bg-amber-400/15 text-amber-300'}`}>
                    {lock.status}{due && lock.status === 'ACTIVE' ? ' · DUE' : ''}
                  </span>
                </div>
                <div className='flex flex-wrap gap-x-4 gap-y-1 text-[11px]'>
                  <span className='text-slate-400'>Principal <b className='text-white'>{money(lock.principal_amount)}</b></span>
                  {Number(lock.profit_amount) > 0 && <span className='text-slate-400'>Profit <b className='text-white'>{money(lock.profit_amount)}</b></span>}
                  {Number(lock.referral_amount) > 0 && <span className='text-slate-400'>Referral <b className='text-white'>{money(lock.referral_amount)}</b></span>}
                </div>
                <div className='flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400'>
                  <span>Start <b className='text-slate-200'>{fmtDate(lock.lock_start_date)}</b></span>
                  <span>Unlock <b className='text-slate-200'>{fmtDate(lock.unlock_date)}</b></span>
                  {closed && lock.released_at && <span>Released <b className='text-slate-200'>{fmtDate(lock.released_at)}</b></span>}
                </div>
                {prog && (
                  <div>
                    <div className='flex justify-between text-[10px] font-bold text-slate-400 mb-1'>
                      <span>{prog.done} / {prog.total} working days</span>
                      <span>{prog.remaining > 0 ? `${prog.remaining} working day${prog.remaining === 1 ? '' : 's'} left` : 'Matured'}</span>
                    </div>
                    <div className='h-2 rounded-full bg-slate-800 overflow-hidden'>
                      <div className='h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all' style={{ width: prog.pct + '%' }} />
                    </div>
                  </div>
                )}
                {lock.hold_reason && <p className='text-[10px] text-slate-500 italic'>“{lock.hold_reason}”</p>}
                {!closed && (
                  <button onClick={() => release(lock)} className='w-full sm:w-auto px-3 py-2 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold flex items-center justify-center gap-1 cursor-pointer hover:bg-emerald-500/30 min-h-[38px]'>
                    <Unlock className='w-3.5 h-3.5' />Release lock
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Notice & warning settings — collapsed by default to keep this page short */}
      <section className='rounded-2xl border border-[#173b7d] bg-[#030a1a]'>
        <button type='button' onClick={() => setShowNotice((v) => !v)} className='w-full flex items-center justify-between p-4 cursor-pointer'>
          <span className='flex items-center gap-2 text-sm font-black text-slate-200'><Megaphone className='w-4 h-4 text-cyan-300' /> Notice &amp; Warning Texts</span>
          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${showNotice ? 'rotate-180' : ''}`} />
        </button>
        {showNotice && (
          <form onSubmit={saveSettings} className='grid grid-cols-1 md:grid-cols-2 gap-3 p-4 pt-0'>
            <textarea placeholder='Global notice text' value={(settingsForm as any).global_notice_text} onChange={(e) => updateSetting('global_notice_text', e.target.value)} className={inputCls + ' md:col-span-2 leading-normal'} rows={2} />
            <select value={(settingsForm as any).global_notice_style} onChange={(e) => updateSetting('global_notice_style', e.target.value)} className={inputCls}>
              <option value='info'>Info</option>
              <option value='warning'>Warning</option>
              <option value='danger'>Danger</option>
              <option value='cyan'>Cyan</option>
              <option value='gold'>Gold</option>
            </select>
            <label className='w-full p-2.5 rounded-lg bg-[#071738] border border-[#173b7d] text-white flex items-center gap-2 cursor-pointer'>
              <input type='checkbox' checked={(settingsForm as any).global_notice_visible} onChange={(e) => updateSetting('global_notice_visible', e.target.checked)} /> Show global notice
            </label>
            <textarea placeholder='Withdrawal warning text' value={(settingsForm as any).withdraw_warning_text} onChange={(e) => updateSetting('withdraw_warning_text', e.target.value)} className={inputCls + ' leading-normal'} rows={2} />
            <textarea placeholder='Investment warning text' value={(settingsForm as any).invest_warning_text} onChange={(e) => updateSetting('invest_warning_text', e.target.value)} className={inputCls + ' leading-normal'} rows={2} />
            <button className='md:col-span-2 rounded-lg bg-emerald-500 py-2.5 font-black text-white flex items-center justify-center gap-1 cursor-pointer hover:bg-emerald-400 transition min-h-[42px]'>
              <Save className='w-3.5 h-3.5' />Save Notice &amp; Warning Settings
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
