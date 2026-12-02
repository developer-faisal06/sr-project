import React, { useState, useEffect } from 'react';
import { Megaphone, Eye, CheckCircle, Wrench, Clock, CalendarDays, Trash2, BellRing, Gauge } from 'lucide-react';
import { notifyError, notifySuccess, notifyWarning } from '../../lib/notify';
import { broadcastSiteNotice } from '../../services/api';

export default function NoticeManager({ settings, onSaveSettings }) {
  const [text, setText] = useState(settings?.notice_text || 'Demo mode only. No real deposits, investments, profit payments or withdrawals are processed.');
  const [badge, setBadge] = useState(settings?.notice_badge || 'DEMO MODE ONLY');
  const [theme, setTheme] = useState(settings?.notice_theme || 'gold');
  const [speed, setSpeed] = useState(settings?.notice_marquee_speed ?? 0);
  const [saved, setSaved] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Maintenance Mode (moved here from System Configuration). When ON,
  // the website and login keep working, but the user dashboard shows a
  // non-dismissible popup with this message and the scheduled window.
  const [mEnabled, setMEnabled] = useState(settings?.maintenance_mode ?? false);
  const [mMessage, setMMessage] = useState(settings?.maintenance_message || '');
  const [mHours, setMHours] = useState(settings?.maintenance_duration_hours ?? 24);
  const [mSaving, setMSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setMEnabled(settings?.maintenance_mode ?? false);
      if (settings?.maintenance_message !== undefined) setMMessage(settings.maintenance_message || '');
      if (settings?.maintenance_duration_hours != null) setMHours(settings.maintenance_duration_hours);
    }
  }, [settings]);

  const handleSaveMaintenance = async (e) => {
    e.preventDefault();
    const hours = Math.max(1, Number(mHours) || 24);
    setMSaving(true);
    try {
      await onSaveSettings({
        maintenance_mode: mEnabled,
        maintenance_message: mMessage.trim(),
        maintenance_duration_hours: hours,
        maintenance_ends_at: mEnabled ? new Date(Date.now() + hours * 3600000).toISOString() : null
      });
      notifySuccess(
        mEnabled ? 'Maintenance Mode ON' : 'Maintenance Mode OFF',
        mEnabled
          ? `Users will see the maintenance popup on their dashboard for the next ${hours} hour(s).`
          : 'The dashboard popup is removed — users have full access again.'
      );
    } catch (err) {
      notifyError('Maintenance Save Failed', err?.message || 'Could not save maintenance settings.');
    } finally { setMSaving(false); }
  };

  useEffect(() => {
    if (settings) {
      if (settings.notice_text) setText(settings.notice_text);
      if (settings.notice_badge) setBadge(settings.notice_badge);
      if (settings.notice_theme) setTheme(settings.notice_theme);
      if (settings.notice_marquee_speed != null) setSpeed(settings.notice_marquee_speed);
    }
  }, [settings]);

  // Publishing a notice: (1) saves text + title + style + speed to the
  // database (both the legacy notice_* fields and the global_* fields
  // the bar prefers, so the homepage marquee updates in real time),
  // and (2) broadcasts a notification to EVERY user.
  const handleSave = async (e) => {
    e.preventDefault();
    setPublishing(true);
    try {
      await onSaveSettings({
        notice_text: text, notice_badge: badge, notice_theme: theme, notice_visible: true,
        global_notice_text: text, global_notice_style: theme, global_notice_visible: true,
        notice_marquee_speed: Math.max(0, Math.min(300, Number(speed) || 0))
      });
    } catch (err) {
      notifyError('Notice Save Failed', err?.message || 'Could not save the notice to the database.');
      setPublishing(false);
      return;
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    try {
      await broadcastSiteNotice({ title: badge || 'Site Notice', message: text });
      notifySuccess('Notice Published', 'The notice is live on the website and a notification was sent to all users.');
    } catch (err) {
      notifyWarning('Notice Live, Notification Failed', 'The notice was saved, but the all-users notification could not be sent: ' + (err?.message || 'unknown error'));
    } finally { setPublishing(false); }
  };

  const getThemeClass = (th) => {
    if (th === 'cyan') return 'from-cyan-500 to-blue-600 text-white border-cyan-400';
    if (th === 'crimson') return 'from-rose-600 to-amber-600 text-white border-rose-400';
    if (th === 'emerald') return 'from-emerald-500 to-teal-700 text-white border-emerald-400';
    return 'from-amber-400 via-yellow-400 to-amber-500 text-slate-950 border-amber-300';
  };

  return (
    <>
    <div className="bg-[#071738] border border-[#173b7d] rounded-2xl p-5 shadow-xl space-y-4 text-xs">
      <div className="flex flex-wrap justify-between items-center gap-2 pb-2 border-b border-[#173b7d]">
        <div className="flex items-center space-x-2">
          <Megaphone className="w-4 h-4 text-amber-400" />
          <h3 className="font-black text-white text-sm">Notice Controller (Live Home Sync)</h3>
        </div>
        {saved && (
          <span className="flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold">
            <CheckCircle className="w-3 h-3" />
            <span>Updated Home Banner!</span>
          </span>
        )}
      </div>

      <div className="space-y-1">
        <span className="font-bold text-amber-400 flex items-center space-x-1"><Eye className="w-3.5 h-3.5" /><span>Live Banner Preview</span></span>
        <div className={`w-full py-2 px-3 rounded-xl font-bold flex items-center justify-center space-x-2 border bg-gradient-to-r ${getThemeClass(theme)}`}>
          <span className="px-2 py-0.5 rounded-full bg-black/25 text-[10px] font-black uppercase flex items-center space-x-1">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping"></span>
            <span>{badge}</span>
          </span>
          <span className="truncate">{text}</span>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-3">
        <div>
          <label className="font-bold text-slate-300 block mb-1">Notice Message Text</label>
          <input type="text" required value={(text ?? '')} onChange={(e) => setText(e.target.value)} className="w-full p-2 rounded bg-[#030a1a] border border-[#173b7d] text-white text-base sm:text-xs" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="font-bold text-slate-300 block mb-1">Badge / Title Tag (shown on the bar)</label>
            <input type="text" required value={(badge ?? '')} onChange={(e) => setBadge(e.target.value.toUpperCase())} className="w-full p-2 rounded bg-[#030a1a] border border-[#173b7d] text-white font-mono text-base sm:text-xs" />
          </div>
          <div>
            <label className="font-bold text-slate-300 block mb-1">Theme Gradient</label>
            <select value={theme} onChange={(e) => setTheme(e.target.value)} className="w-full p-2 rounded bg-[#030a1a] border border-[#173b7d] text-white text-base sm:text-xs">
              <option value="gold">👑 Gold Luxury (Default)</option>
              <option value="cyan">💎 Cyber Neon Blue</option>
              <option value="emerald">🟢 Emerald Green</option>
              <option value="crimson">🔴 Crimson Alert</option>
            </select>
          </div>
        </div>

        <div>
          <label className="font-bold text-slate-300 block mb-1 flex items-center gap-1"><Gauge className="w-3.5 h-3.5" /> Marquee Speed (seconds per full pass)</label>
          <div className="flex flex-wrap items-center gap-2">
            <input type="number" min="0" max="300" value={(speed ?? '')} onChange={(e) => setSpeed(e.target.value)} className="w-24 p-2 rounded bg-[#030a1a] border border-[#173b7d] text-white text-base sm:text-xs" />
            {[{ label: 'Auto', v: 0 }, { label: 'Slow · 60s', v: 60 }, { label: 'Medium · 40s', v: 40 }, { label: 'Fast · 25s', v: 25 }, { label: 'Very Fast · 15s', v: 15 }].map((p) => (
              <button type="button" key={p.label} onClick={() => setSpeed(p.v)} className={`px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer ${Number(speed) === p.v ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-[#030a1a] text-slate-300 border-[#173b7d]'}`}>{p.label}</button>
            ))}
          </div>
          <p className="text-[10px] text-slate-500 mt-1">0 / Auto = speed adjusts to the text length. The holiday segment from Lock &amp; Release scrolls in the same marquee line.</p>
        </div>

        <p className="flex items-start gap-1.5 text-[11px] text-cyan-300 bg-cyan-500/10 border border-cyan-500/30 rounded-lg px-3 py-2">
          <BellRing className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>Publishing also sends a <b>notification to all users</b> (their notification bell), instantly and in real time.</span>
        </p>

        <button type="submit" disabled={publishing} className="px-5 py-2 rounded-xl bg-amber-400 text-slate-950 font-black uppercase shadow-lg cursor-pointer disabled:opacity-50">
          {publishing ? 'Publishing…' : 'Broadcast Notice to Website'}
        </button>
      </form>
    </div>

    <div className="bg-[#071738] border border-rose-500/40 rounded-2xl p-5 shadow-xl space-y-4 text-xs mt-4">
      <div className="flex flex-wrap justify-between items-center gap-2 pb-2 border-b border-[#173b7d]">
        <div className="flex items-center space-x-2">
          <Wrench className="w-4 h-4 text-rose-400" />
          <h3 className="font-black text-white text-sm">Maintenance Mode (Dashboard Popup)</h3>
        </div>
        <span className={`px-2.5 py-0.5 rounded-full font-black ${mEnabled ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-700/60 text-slate-300'}`}>
          {mEnabled ? '● ON' : '○ OFF'}
        </span>
      </div>

      <p className="text-slate-400 leading-relaxed">
        When ON: the website, homepage and login keep working normally — but as soon as a user opens their
        <b className="text-slate-200"> dashboard</b>, a popup appears that <b className="text-slate-200">cannot be closed</b>.
        It shows your message, today's date and the maintenance end time. Turn it OFF here to give users their dashboard back.
      </p>

      <form onSubmit={handleSaveMaintenance} className="space-y-3">
        <label className="flex items-start gap-2.5 rounded-xl bg-[#030a1a] border border-[#173b7d] p-3 cursor-pointer">
          <input type="checkbox" checked={mEnabled} onChange={(e) => setMEnabled(e.target.checked)} className="rounded accent-rose-500 w-4 h-4 shrink-0 mt-0.5" />
          <span className="text-slate-200 font-bold">Enable maintenance mode (dashboard popup for all users)</span>
        </label>

        <div>
          <label className="font-bold text-slate-300 block mb-1">Popup Message (users will read this)</label>
          <textarea
            value={(mMessage ?? '')}
            onChange={(e) => setMMessage(e.target.value)}
            rows={3}
            placeholder="e.g. Our dashboard is under scheduled maintenance. Deposits, profits and balances are safe — please check back soon."
            className="w-full p-2.5 rounded-lg bg-[#030a1a] border border-[#173b7d] text-white text-base sm:text-xs leading-relaxed"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label className="font-bold text-slate-300 block mb-1 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Duration (hours)</label>
            <input type="number" min="1" max="720" value={(mHours ?? '')} onChange={(e) => setMHours(e.target.value)} className="w-full p-2 rounded bg-[#030a1a] border border-[#173b7d] text-white text-base sm:text-xs" />
            <p className="text-[10px] text-slate-500 mt-1">Counted from the moment you save. The popup shows the end date &amp; time and the remaining time.</p>
          </div>
          {settings?.maintenance_mode && settings?.maintenance_ends_at && (
            <p className="text-[11px] text-rose-300 font-bold">
              Currently ON — scheduled to end {new Date(settings.maintenance_ends_at).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} (Dhaka).
              Saving again restarts the window.
            </p>
          )}
        </div>

        <button type="submit" disabled={mSaving} className="px-5 py-2.5 rounded-xl bg-rose-500 text-white font-black uppercase shadow-lg cursor-pointer hover:bg-rose-400 transition disabled:opacity-50">
          {mSaving ? 'Saving…' : 'Save Maintenance Mode'}
        </button>
      </form>
    </div>

    <div className="bg-[#071738] border border-[#173b7d] rounded-2xl p-5 shadow-xl space-y-3 text-xs mt-4">
      <div className="flex items-center space-x-2 pb-2 border-b border-[#173b7d]">
        <CalendarDays className="w-4 h-4 text-cyan-300" />
        <h3 className="font-black text-white text-sm">Holiday Notice (auto)</h3>
      </div>
      <p className="text-slate-400 leading-relaxed">
        When you save day-offs in <b className="text-slate-200">Lock &amp; Release</b>, the holiday is announced automatically:
        this text is appended after the main notice on the Notice Bar, in the same style and on the same single line.
        Saving new day-offs replaces it.
      </p>
      {settings?.holiday_notice ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#030a1a] border border-[#173b7d] p-3">
          <span className="text-slate-200 font-bold">📅 {settings.holiday_notice}</span>
          <button
            type="button"
            onClick={async () => { try { await onSaveSettings({ holiday_notice: '' }); notifySuccess('Holiday Notice Cleared', 'The holiday segment no longer shows on the Notice Bar.'); } catch (err) { notifyError('Clear Failed', err?.message || 'Could not clear the holiday notice.'); } }}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 font-bold cursor-pointer hover:bg-rose-500/30"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
        </div>
      ) : (
        <p className="text-slate-500">No holiday notice right now — save day-offs in Lock &amp; Release and it will appear here.</p>
      )}
    </div>
    </>
  );
}
