import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, User, Settings, Shield, Headphones, LogOut, Home, SlidersHorizontal, Menu } from 'lucide-react';
import NotificationCenter from '../NotificationCenter';

export default function Header({
  user,
  onBackHome,
  onLogout,
  onOpenSettings,
  onOpenSupport,
  onOpenNotifications,
  logoUrl
}) {
  const [dropdown, setDropdown] = useState(false);
  const menuRef = useRef(null);
  // The header shows the user's Display Name / Nickname (set in Profile
  // Settings) above the ID; the full legal name is the fallback.
  const displayName = (user.display_name || '').trim() || user.name || 'User';
  const initials = (displayName || 'User').split(/\s+/).map((part) => part.replace(/[^A-Za-z]/g, '')).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const avatarUrl = user.avatar_url || user.avatarUrl;

  // Clicking anywhere outside the user menu closes it.
  useEffect(() => {
    if (!dropdown) return;
    const onPointerDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setDropdown(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setDropdown(false); };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [dropdown]);

  return (
    <div className="sticky top-2 sm:top-3 z-40 px-2 sm:px-4 lg:px-6 w-full">
      <header className="clay-card px-4 sm:px-6 py-2.5 sm:py-3 flex flex-nowrap items-center justify-between gap-2 min-h-14 min-w-0 border border-cyan-500/20">
        <div className="flex items-center gap-2 min-w-0">
          {logoUrl === null
            ? <span className="block h-9 w-[104px] shrink-0" aria-hidden="true" />
            : logoUrl
            ? <img src={logoUrl} alt="SR Investment" className="h-9 w-auto max-w-[104px] object-contain shrink-0" />
            : <span className="flex h-9 w-9 shrink-0 items-end justify-center gap-1 rounded-xl bg-gradient-to-tr from-cyan-400 via-sky-500 to-blue-600 p-2 shadow-lg shadow-cyan-500/30"><i className="h-2 w-1 bg-slate-950 rounded-xs" /><i className="h-4 w-1 bg-slate-950 rounded-xs" /><i className="h-5 w-1 bg-slate-950 rounded-xs" /></span>}
          <button type="button" onClick={onBackHome} className="btn-neu-clay p-2 rounded-xl bg-slate-800/80 text-cyan-400 hover:text-white hidden lg:flex items-center justify-center shrink-0" title="Home">
            <Home className="w-4 h-4" />
          </button>
          {/* Breadcrumb cluster (Home pill + / + Dashboard) is desktop-only:
              on mobile the dashboard header carries no breadcrumb. */}
          <button type="button" onClick={onBackHome} className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/20 hover:text-white text-[11px] font-black tracking-wide shrink-0 cursor-pointer transition-colors" title="Go to the home page">
            <Home className="w-3.5 h-3.5" /><span>Home</span>
          </button>
          <span className="text-slate-600 font-bold hidden lg:inline">/</span>
          <span className="text-xs font-black text-cyan-400 tracking-wide truncate hidden lg:inline">Dashboard</span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
          {/* Live account status from the database, positioned immediately left of notifications */}
          {(() => {
            const accountStatus = String(user?.status ?? 'Active');
            const isActive = accountStatus.toLowerCase() === 'active';
            return (
              <div
                className={`hidden lg:flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full border text-[10px] sm:text-[11px] font-black tracking-wide shadow-sm select-none ${
                  isActive
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                }`}
                title={`Account Status: ${accountStatus}`}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${isActive ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
                <span className="capitalize">{accountStatus}</span>
              </div>
            );
          })()}

          <div className="btn-neu-clay rounded-full">
            <NotificationCenter userId={user?.id} isAdmin={user?.role === 'admin'} onNavigate={onOpenSupport} onOpenNotificationsTab={onOpenNotifications} />
          </div>

          {/* User Profile */}
          <div className="relative" ref={menuRef}>
            <div 
              onClick={() => setDropdown(!dropdown)}
              className="btn-neu-clay flex items-center gap-2 bg-slate-900 border border-cyan-500/30 px-2.5 py-1.5 rounded-full cursor-pointer transition max-w-[9rem] sm:max-w-none"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-400 to-blue-600 p-0.5 shadow-md shadow-cyan-500/20 overflow-hidden">
                {avatarUrl ? (
                  <img src={avatarUrl} alt={user.name || 'Profile'} className="w-full h-full rounded-full object-cover" />
                ) : (
                  <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center text-cyan-300 font-black text-xs">
                    {initials}
                  </div>
                )}
              </div>
              <div className="flex flex-col text-left leading-tight hidden sm:block">
                <div className="flex items-center space-x-1">
                  <span className="text-xs font-black text-white truncate max-w-[6rem]">{displayName}</span>
                  <ChevronDown className="w-3 h-3 text-cyan-400" />
                </div>
                <span className="text-[10px] font-semibold text-cyan-400/90 font-mono">ID: {user.id}</span>
              </div>
            </div>

            {dropdown && (
              <div className="clay-card absolute right-0 mt-2 w-[min(88vw,18rem)] bg-slate-950/95 border border-cyan-500/30 rounded-2xl p-2.5 z-50 text-xs animate-scale-in shadow-2xl">
                <div className="px-3 py-2 border-b border-slate-800 text-slate-300">
                  <span className="font-bold text-white block truncate">{displayName}</span>
                  {displayName !== user.name && <span className="text-[10px] text-slate-400 truncate block">{user.name}</span>}
                  <span className="text-[10px] text-cyan-400 truncate block font-mono">{user.email}</span>
                  <span className="inline-block mt-1 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
                    {user.role === 'admin' ? 'Administrator' : 'Verified User'}
                  </span>
                </div>
                <button onClick={() => { onOpenSettings?.(); setDropdown(false); }} className="w-full flex items-center space-x-2 text-left px-3 py-2 hover:bg-slate-800/80 rounded-xl text-slate-200 hover:text-cyan-300 font-semibold mt-1 transition-colors">
                  <User className="w-3.5 h-3.5 text-cyan-400" /><span>View Profile</span>
                </button>
                <button onClick={() => { onOpenSettings?.(); setDropdown(false); }} className="w-full flex items-center space-x-2 text-left px-3 py-2 hover:bg-slate-800/80 rounded-xl text-slate-200 hover:text-cyan-300 font-semibold transition-colors">
                  <Settings className="w-3.5 h-3.5 text-cyan-400" /><span>Edit Profile</span>
                </button>
                <button onClick={() => { onOpenSettings?.(); setDropdown(false); }} className="w-full flex items-center space-x-2 text-left px-3 py-2 hover:bg-slate-800/80 rounded-xl text-slate-200 hover:text-cyan-300 font-semibold transition-colors">
                  <Shield className="w-3.5 h-3.5 text-cyan-400" /><span>Account Settings</span>
                </button>
                <button onClick={() => { onOpenSettings?.(); setDropdown(false); }} className="w-full flex items-center space-x-2 text-left px-3 py-2 hover:bg-slate-800/80 rounded-xl text-slate-200 hover:text-cyan-300 font-semibold transition-colors">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" /><span>Change Password</span>
                </button>
                <button onClick={() => { onOpenSupport?.(); setDropdown(false); }} className="w-full flex items-center space-x-2 text-left px-3 py-2 hover:bg-slate-800/80 rounded-xl text-slate-200 hover:text-cyan-300 font-semibold transition-colors">
                  <Headphones className="w-3.5 h-3.5 text-cyan-400" /><span>Help & Support</span>
                </button>
                <button onClick={onLogout || onBackHome} className="w-full flex items-center space-x-2 text-left px-3 py-2 hover:bg-rose-950/40 rounded-xl text-rose-300 font-semibold transition-colors">
                  <LogOut className="w-3.5 h-3.5" /><span>Logout</span>
                </button>
              </div>
            )}
          </div>

          <button type="button" aria-label="Open main navigation" onClick={() => window.dispatchEvent(new CustomEvent('sr:toggle-nav'))} className="sr-touch-target flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-400/50 bg-slate-900/95 text-cyan-400 shadow-lg active:scale-95 lg:hidden cursor-pointer">
            <Menu className="h-6 w-6 stroke-[2.5]" />
          </button>

        </div>
      </header>
    </div>
  );
}
