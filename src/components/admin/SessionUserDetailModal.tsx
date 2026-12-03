import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, User, Mail, Phone, Hash, MapPin, Navigation, Globe, MonitorSmartphone,
  Clock, LogIn, LogOut, ShieldCheck, RefreshCw, ExternalLink
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';

// Read-only user + session detail popup for the Logged In Devices tab.
// Opened from the Eye (View) button on both the Logged In and Logged Out
// lists. Fetches the user's CURRENT profile row from profiles at click
// time (admins can read profiles); if the profile was deleted after the
// session was recorded, it falls back to the session's stored snapshot
// (user_name / user_email) so the popup never breaks.
// Rendered through a portal at body level — same lesson as
// NotificationDetailModal: inside a dashboard layout the popup would
// otherwise risk being trapped in a stacking context on mobile.
export default function SessionUserDetailModal({ session, online, onClose }: any) {
  const [mounted, setMounted] = useState(false);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!session?.user_id) { setLoading(false); return; }
      try {
        const { data } = await supabase.from('profiles').select('*').eq('id', session.user_id).maybeSingle();
        if (!cancelled) setProfile(data || null);
      } catch {
        if (!cancelled) setProfile(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [session?.user_id]);

  if (!session || !mounted) return null;

  const name = profile?.name || session.user_name || session.user_id;
  const displayName = profile?.display_name || null;
  const email = profile?.email || session.user_email || '—';
  const phone = profile?.phone || 'Not provided';
  const hasGps = session.gps_status === 'granted' && session.gps_lat != null && session.gps_lng != null;
  const mapsUrl = hasGps ? `https://www.google.com/maps?q=${session.gps_lat},${session.gps_lng}` : null;
  const fmt = (iso: any) => (iso ? new Date(iso).toLocaleString() : '—');

  const Row = ({ icon: Icon, label, children, mono }: any) => (
    <div className="flex items-start justify-between gap-3 py-2 border-b border-[#173870]/50 last:border-0">
      <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0 pt-0.5">
        <Icon className="w-3.5 h-3.5 text-amber-300/80" /> {label}
      </span>
      <span className={`text-xs text-right text-slate-100 font-bold break-words min-w-0 ${mono ? 'font-mono' : ''}`}>{children}</span>
    </div>
  );

  const SectionTitle = ({ children }: any) => (
    <h4 className="text-[10px] font-black uppercase tracking-[0.15em] text-amber-300 mt-4 mb-1">{children}</h4>
  );

  return createPortal(
    <div className="fixed inset-0 z-[220] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" aria-label="User session details">
      <div className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-amber-400/40 bg-[#07193d] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 sticky top-0" />
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl border border-[#173870] bg-[#030c1f] flex items-center justify-center text-amber-300 font-black text-base shrink-0 overflow-hidden">
              {profile?.avatar_url
                ? <img src={profile.avatar_url} alt={name} className="w-full h-full object-cover" />
                : (String(name || 'U').slice(0, 2).toUpperCase())}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-black text-white truncate">{name}</h3>
                {online
                  ? <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider text-emerald-300 bg-emerald-500/10 border border-emerald-500/30">Online</span>
                  : <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider text-slate-400 bg-slate-500/10 border border-slate-500/30">Offline</span>}
              </div>
              {displayName && <p className="text-xs text-slate-300">Display name: <span className="font-bold text-white">{displayName}</span></p>}
              <p className="text-[10px] text-slate-400 font-mono break-all">{session.user_id}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>

          {loading ? (
            <div className="py-10 text-center text-amber-300 flex items-center justify-center gap-2 text-sm">
              <RefreshCw className="w-4 h-4 animate-spin" /> Loading user info…
            </div>
          ) : (
            <>
              {!profile && (
                <p className="mt-4 px-3 py-2 rounded-xl bg-amber-400/10 border border-amber-400/30 text-amber-200 text-[11px] font-bold">
                  This user's profile no longer exists — showing the information saved with the session.
                </p>
              )}

              <SectionTitle>User Information</SectionTitle>
              <div>
                <Row icon={User} label="Full Name">{name}</Row>
                {displayName && <Row icon={User} label="Display Name">{displayName}</Row>}
                <Row icon={Hash} label="User ID" mono>{session.user_id}</Row>
                <Row icon={Mail} label="Email">{email}</Row>
                <Row icon={Phone} label="Phone">{phone}</Row>
                {profile?.country && <Row icon={Globe} label="Country">{profile.country}</Row>}
                {profile?.role && <Row icon={ShieldCheck} label="Role"><span className="uppercase">{profile.role}</span></Row>}
                {profile?.status && <Row icon={ShieldCheck} label="Status">{profile.status}</Row>}
              </div>

              <SectionTitle>Location</SectionTitle>
              <div>
                {hasGps ? (
                  <>
                    <Row icon={Navigation} label="Type">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider text-emerald-300 bg-emerald-500/10 border border-emerald-500/30">
                        <Navigation className="w-3 h-3" /> Exact GPS
                      </span>
                    </Row>
                    <Row icon={MapPin} label="Latitude" mono>{Number(session.gps_lat).toFixed(6)}</Row>
                    <Row icon={MapPin} label="Longitude" mono>{Number(session.gps_lng).toFixed(6)}</Row>
                    {session.gps_area && <Row icon={MapPin} label="Area">{session.gps_area}</Row>}
                    {session.gps_accuracy != null && <Row icon={Navigation} label="Accuracy">±{Math.round(session.gps_accuracy)} m</Row>}
                    <div className="pt-2.5">
                      <a href={mapsUrl!} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/10 border border-cyan-500/40 hover:bg-cyan-500/20 text-cyan-300 text-xs font-bold transition">
                        <MapPin className="w-3.5 h-3.5" /> Open in Google Maps <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </>
                ) : (
                  <>
                    <Row icon={Globe} label="Type">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider text-sky-300 bg-sky-500/10 border border-sky-500/30">
                        <Globe className="w-3 h-3" /> Approx (IP)
                      </span>
                    </Row>
                    <Row icon={MapPin} label="Approx Area">{[session.ip_city, session.ip_country].filter(Boolean).join(', ') || 'Not available'}</Row>
                    <Row icon={Navigation} label="GPS Status">
                      <span className="capitalize">{session.gps_status || 'Not shared'}</span>
                      {session.gps_status === 'denied' ? ' (user blocked location)' : session.gps_status === 'dismissed' ? ' (prompt dismissed)' : ''}
                    </Row>
                  </>
                )}
              </div>

              <SectionTitle>Session &amp; Device</SectionTitle>
              <div>
                <Row icon={MonitorSmartphone} label="Device">{session.device_label || 'Unknown device'}</Row>
                <Row icon={Globe} label="Browser / OS">{[session.browser, session.os].filter(Boolean).join(' · ') || '—'}{session.device_type ? ` · ${session.device_type}` : ''}</Row>
                {session.ip_address && <Row icon={Globe} label="IP Address" mono>{session.ip_address}</Row>}
                <Row icon={LogIn} label="Login Time">{fmt(session.login_at)}</Row>
                <Row icon={Clock} label="Last Seen">{fmt(session.last_seen_at)}</Row>
                {session.ended_at && <Row icon={LogOut} label="Logout Time">{fmt(session.ended_at)}</Row>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>, document.body
  );
}
