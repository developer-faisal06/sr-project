import React, { useEffect, useMemo, useState } from 'react';
import {
  MonitorSmartphone, RefreshCw, MapPin, Globe, LogOut, Smartphone, Clock, ShieldCheck, Navigation, UserCheck, UserX, Eye
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { notifySuccess, notifyError } from '../../lib/notify';
import SessionUserDetailModal from './SessionUserDetailModal';

// Admin "Logged In Devices" tab: every live auth session, straight
// from public.user_sessions with realtime updates. A session counts as
// ONLINE while its 45-second heartbeat is fresh (last seen < 90s ago).
// Location shows exact GPS (with a Google Maps link) when the user
// granted the browser permission after the security prompt, otherwise
// the approximate IP-based city. Force Logout flags the row; the
// device signs itself out on its next heartbeat/realtime ping.
const ONLINE_WINDOW_MS = 90000;

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return `${Math.floor(diff / 86400000)}d ago`;
}

function LocationCell({ s }: any) {
  if (s.gps_status === 'granted' && s.gps_lat != null && s.gps_lng != null) {
    const url = `https://www.google.com/maps?q=${s.gps_lat},${s.gps_lng}`;
    return (
      <div className="space-y-0.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider text-emerald-300 bg-emerald-500/10 border border-emerald-500/30">
          <Navigation className="w-3 h-3" /> Exact GPS
        </span>
        {s.gps_area && <p className="text-[11px] font-bold text-slate-200">{s.gps_area}</p>}
        <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[11px] text-cyan-300 hover:underline font-mono">
          <MapPin className="w-3 h-3 shrink-0" /> {Number(s.gps_lat).toFixed(5)}, {Number(s.gps_lng).toFixed(5)}
        </a>
        {s.gps_accuracy != null && <p className="text-[10px] text-slate-500">±{Math.round(s.gps_accuracy)} m accuracy</p>}
      </div>
    );
  }
  if (s.ip_city || s.ip_country) {
    return (
      <div className="space-y-0.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider text-sky-300 bg-sky-500/10 border border-sky-500/30">
          <Globe className="w-3 h-3" /> Approx (IP)
        </span>
        <p className="text-[11px] text-slate-300">{[s.ip_city, s.ip_country].filter(Boolean).join(', ')}</p>
        {s.gps_status === 'denied' && <p className="text-[10px] text-slate-500">GPS permission denied</p>}
        {s.gps_status === 'dismissed' && <p className="text-[10px] text-slate-500">GPS prompt dismissed</p>}
      </div>
    );
  }
  return <span className="text-[11px] text-slate-500">Not shared</span>;
}

export default function LoggedInDevicesView() {
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<'in' | 'out'>('in');
  const [viewSession, setViewSession] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [, setTick] = useState(0);

  const load = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('user_sessions')
        .select('*')
        .order('last_seen_at', { ascending: false })
        .limit(300);
      if (error) throw error;
      setSessions(data || []);
    } catch (e) {
      console.warn('Could not load sessions:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const applyChange = (payload: any) => {
      if (payload.eventType === 'INSERT') setSessions((prev) => [payload.new, ...prev.filter((s) => s.id !== payload.new.id)]);
      else if (payload.eventType === 'UPDATE') setSessions((prev) => prev.map((s) => s.id === payload.new.id ? payload.new : s));
      else if (payload.eventType === 'DELETE') setSessions((prev) => prev.filter((s) => s.id !== payload.old.id));
    };
    const channel = supabase.channel(`admin-user-sessions-${Math.random().toString(36).slice(2, 9)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_sessions' }, applyChange)
      .subscribe();
    // Re-render every 20s so "online" dots and "last seen" stay honest
    // even without any database change.
    const ticker = setInterval(() => setTick((t) => t + 1), 20000);
    return () => { supabase.removeChannel(channel); clearInterval(ticker); };
  }, []);

  const isOnline = (s: any) => !s.ended_at && Date.now() - new Date(s.last_seen_at).getTime() < ONLINE_WINDOW_MS;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((s) =>
      (s.user_name || '').toLowerCase().includes(q) ||
      (s.user_email || '').toLowerCase().includes(q) ||
      (s.user_id || '').toLowerCase().includes(q) ||
      (s.device_label || '').toLowerCase().includes(q) ||
      (s.browser || '').toLowerCase().includes(q) ||
      (s.ip_city || '').toLowerCase().includes(q) ||
      (s.ip_country || '').toLowerCase().includes(q)
    );
  }, [sessions, search]);

  const online = filtered.filter(isOnline);
  const loggedOut = filtered.filter((s) => !isOnline(s));
  const onlineUsers = new Set(online.map((s) => s.user_id)).size;
  const gpsCount = online.filter((s) => s.gps_status === 'granted').length;
  const visible = subTab === 'in' ? online : loggedOut;

  const forceLogout = async (s: any) => {
    try {
      const { error } = await supabase.from('user_sessions').update({ force_logout: true }).eq('id', s.id);
      if (error) throw error;
      setSessions((prev) => prev.map((row) => row.id === s.id ? { ...row, force_logout: true } : row));
      notifySuccess('Force Logout Sent', `${s.user_name || s.user_email || s.user_id} will be signed out on that device within a minute.`);
    } catch {
      notifyError('Failed', 'Could not send the force-logout signal.');
    }
  };

  const deviceRow = (s: any, showUser: boolean = true) => (
    <div key={s.id} className="py-4 px-3 sm:px-4 rounded-2xl hover:bg-[#07193d]/50 flex flex-col lg:flex-row lg:items-center gap-4">
      <div className="flex items-start gap-3.5 min-w-0 flex-1">
        <div className="relative shrink-0">
          <div className="w-10 h-10 rounded-2xl border border-[#173870] bg-[#030c1f] flex items-center justify-center text-slate-300">
            <Smartphone className="w-5 h-5" />
          </div>
          <span className={`absolute -top-1 -right-1 w-3 h-3 rounded-full ring-2 ring-[#051330] ${isOnline(s) ? 'bg-emerald-400' : 'bg-slate-600'}`} />
        </div>
        <div className="space-y-1 min-w-0 flex-1">
          {showUser && (
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-black text-white truncate">{s.user_name || s.user_id}</h4>
              <span className="text-[10px] text-slate-400 font-mono">{s.user_id}</span>
              {isOnline(s)
                ? <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider text-emerald-300 bg-emerald-500/10 border border-emerald-500/30">Online</span>
                : <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider text-slate-400 bg-slate-500/10 border border-slate-500/30">Offline</span>}
              {s.force_logout && <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider text-rose-300 bg-rose-500/10 border border-rose-500/30">Logout sent</span>}
            </div>
          )}
          {showUser && <p className="text-[11px] text-slate-400 truncate">{s.user_email || ''}</p>}
          <p className="text-xs text-slate-200 font-bold">{s.device_label || 'Unknown device'}</p>
          <p className="text-[11px] text-slate-400">{s.browser || ''}{s.os ? ` · ${s.os}` : ''}{s.device_type ? ` · ${s.device_type}` : ''}{s.ip_address ? ` · IP ${s.ip_address}` : ''}</p>
          <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500 pt-0.5 font-mono">
            <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> Login: {s.login_at ? new Date(s.login_at).toLocaleString() : '—'}</span>
            <span>Last seen: {s.last_seen_at ? timeAgo(s.last_seen_at) : '—'}</span>
          </div>
        </div>
      </div>
      <div className="shrink-0 lg:w-52"><LocationCell s={s} /></div>
      <div className="shrink-0 flex items-center gap-2">
        <button type="button" onClick={() => setViewSession(s)} title="View" aria-label="View user details" className="p-2 rounded-xl bg-[#030c1f] border border-[#173870] hover:border-amber-400 text-slate-300 hover:text-white transition">
          <Eye className="w-4 h-4" />
        </button>
        {isOnline(s) && !s.force_logout && (
          <button type="button" onClick={() => forceLogout(s)} className="px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/40 hover:bg-rose-500/20 text-rose-300 text-xs font-bold transition flex items-center gap-1.5">
            <LogOut className="w-3.5 h-3.5" /> Force Logout
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-[#091f4d] via-[#09245c] to-[#0e3b91] border border-amber-400/40 rounded-3xl p-6 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-300 font-bold text-xs mb-1">
            <MonitorSmartphone className="w-3.5 h-3.5" /> Logged In Devices
          </div>
          <h2 className="text-2xl font-black text-white">Who Is Signed In Right Now</h2>
          <p className="text-slate-300 text-xs">Live sessions from the database — device, browser, IP location and GPS (when the user allowed it).</p>
        </div>
        <button onClick={load} disabled={loading} className="p-2.5 rounded-xl bg-[#051330] border border-[#173870] hover:border-amber-400 text-slate-300 hover:text-white transition shadow" title="Refresh">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-amber-400' : ''}`} />
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-[#051330] border border-emerald-500/30 rounded-2xl p-4 shadow-xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">Online Now</span>
          <span className="text-2xl font-black text-emerald-400 mt-1 block">{online.length}</span>
        </div>
        <div className="bg-[#051330] border border-[#173870] rounded-2xl p-4 shadow-xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Users Online</span>
          <span className="text-2xl font-black text-white mt-1 block">{onlineUsers}</span>
        </div>
        <div className="bg-[#051330] border border-cyan-500/30 rounded-2xl p-4 shadow-xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 block">GPS Shared</span>
          <span className="text-2xl font-black text-cyan-300 mt-1 block">{gpsCount}</span>
        </div>
        <div className="bg-[#051330] border border-slate-500/30 rounded-2xl p-4 shadow-xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Logged Out</span>
          <span className="text-2xl font-black text-slate-300 mt-1 block">{loggedOut.length}</span>
        </div>
      </div>

      <div className="bg-[#051330] border border-[#173870] rounded-2xl p-4 shadow-xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-[#030c1f] p-1 rounded-xl border border-[#143269]">
          <button onClick={() => setSubTab('in')} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${subTab === 'in' ? 'bg-amber-400 text-slate-950 font-black shadow' : 'text-slate-400 hover:text-white'}`}>
            <UserCheck className="w-3.5 h-3.5" /> Logged In Users
          </button>
          <button onClick={() => setSubTab('out')} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${subTab === 'out' ? 'bg-amber-400 text-slate-950 font-black shadow' : 'text-slate-400 hover:text-white'}`}>
            <UserX className="w-3.5 h-3.5" /> Logged Out Users
          </button>
        </div>
        <input type="text" placeholder="Search user, device, city..." value={search} onChange={(e) => setSearch(e.target.value)} className="px-3.5 py-2 rounded-xl bg-[#030c1f] border border-[#173a78] text-white text-base sm:text-xs outline-none focus:border-amber-400 w-full sm:w-64" />
      </div>

      <div className="bg-[#051330] border border-[#173870] rounded-3xl p-6 shadow-xl">
        {loading ? (
          <div className="p-12 text-center text-amber-300 flex items-center justify-center gap-2"><RefreshCw className="w-5 h-5 animate-spin" /><span>Loading sessions...</span></div>
        ) : visible.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-slate-800/60 border border-slate-700 mx-auto flex items-center justify-center text-slate-400"><ShieldCheck className="w-6 h-6" /></div>
            <p className="text-sm font-bold text-slate-300">{subTab === 'in' ? 'No one is logged in right now' : 'No logged-out sessions yet'}</p>
            <p className="text-xs text-slate-500">{subTab === 'in' ? 'Signed-in users will appear here in real time.' : 'Users who sign out will be listed here.'}</p>
          </div>
        ) : subTab === 'in' ? (
          <div className="divide-y divide-[#173870]/60">{visible.map((s) => deviceRow(s))}</div>
        ) : (
          <div className="divide-y divide-[#173870]/60">
            {visible.map((s) => (
              <div key={s.id} className="py-3 px-3 sm:px-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl border border-[#173870] bg-[#030c1f] flex items-center justify-center text-slate-500 shrink-0">
                    <Smartphone className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-200 truncate">{s.user_name || s.user_id}</p>
                    <p className="text-[10px] text-slate-500 font-mono">{s.user_id}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <p className="text-[11px] text-slate-400 text-right">
                    {s.ended_at
                      ? <>Logged out<br /><span className="text-slate-200 font-bold">{new Date(s.ended_at).toLocaleString()}</span></>
                      : <>Last active<br /><span className="text-slate-200 font-bold">{s.last_seen_at ? new Date(s.last_seen_at).toLocaleString() : '—'}</span></>}
                  </p>
                  <button type="button" onClick={() => setViewSession(s)} title="View" aria-label="View user details" className="p-2 rounded-xl bg-[#030c1f] border border-[#173870] hover:border-amber-400 text-slate-300 hover:text-white transition">
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {viewSession && (
        <SessionUserDetailModal session={viewSession} online={isOnline(viewSession)} onClose={() => setViewSession(null)} />
      )}
    </div>
  );
}
