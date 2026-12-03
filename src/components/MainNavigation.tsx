import React, { useEffect, useMemo, useState } from 'react';
import {
  Menu, X, Home, Info, LineChart, Layers, ShieldCheck, LayoutDashboard, TrendingUp,
  Users, Bell, ArrowLeftRight, Download, Upload, RefreshCw, Headphones, Settings,
  LogOut, Clock, CreditCard, Wallet, Bot, MessagesSquare, Inbox, Sliders, LayoutPanelTop,
  Megaphone, ChevronRight, Shield, PanelLeftClose, PanelLeftOpen, MonitorSmartphone
} from 'lucide-react';
import { promptInstall, useAppInstalled, isAndroidDevice } from '../lib/installApp';
import InstallHelpModal from './InstallHelpModal';
import InstallProgressModal from './InstallProgressModal';
import ApkDownloadModal from './ApkDownloadModal';

const getNavPublicItems = (isLoggedIn, userRole) => {
  const base = [
    ['home', 'Home', Home],
    ['about', 'About', Info],
    ['markets', 'Markets', LineChart],
    ['plans', 'Plans', Layers],
    ['terms', 'Terms', Shield],
    ['contact', 'Contact', Headphones],
    ['install-app', 'Install App', Download]
  ];
  if (isLoggedIn) {
    if (userRole === 'admin') {
      base.splice(1, 0, ['admin', 'Admin Panel', Shield]);
    } else {
      base.splice(1, 0, ['dashboard', 'Dashboard', LayoutDashboard]);
    }
  }
  return base;
};
const userItems = [
  ['install-app', 'Install App', Download],
  ['dashboard', 'Dashboard', LayoutDashboard], ['investments', 'My Investments', TrendingUp], ['referral', 'Referral', Users],
  ['kyc', 'KYC Verification', ShieldCheck], ['notifications', 'Notifications', Bell], ['transactions', 'Transactions', ArrowLeftRight],
  ['deposit', 'Deposit', Download], ['withdraw', 'Withdrawal', Upload], ['reinvestment', 'Reinvestment', RefreshCw],
  ['support', 'Support / Help', Headphones], ['settings', 'Settings', Settings]
];
const adminSections = [
  {
    title: 'OVERVIEW',
    items: [
      ['home', 'Home', Home],
      ['install-app', 'Install App', Download],
      ['dashboard', 'Admin Panel', Shield],
      ['notifications', 'Notifications', Bell],
      ['devices', 'Logged In Devices', MonitorSmartphone],
      ['withdrawals', 'Withdrawals Queue', Clock],
      ['notice', 'Notice', Megaphone],
      ['locks', 'Lock & Release', Shield],
      ['deposits', 'Deposit Review', CreditCard],
      ['profit-logs', 'Daily Profit Logs', TrendingUp]
    ]
  },
  {
    title: 'MANAGEMENT',
    items: [
      ['plans', 'Plans', Layers],
      ['users', 'Users', Users],
      ['kyc-review', 'KYC Review', ShieldCheck],
      ['referral', 'Referral Network', Users],
      ['payments', 'Payments & QR', Wallet],
      ['config', 'System Config', Settings]
    ]
  },
  {
    title: 'SUPPORT',
    items: [
      ['ai-support', 'Support Control', Bot],
      ['support-messages', 'Support Messages', MessagesSquare],
      ['support-tickets', 'Support Tickets', MessagesSquare],
      ['support-customization', 'Support Design', Sliders],
      ['support-builder', 'Support Builder', LayoutPanelTop],
      ['support-faq', 'Support FAQ', MessagesSquare],
      ['inbox', 'Inbox', Inbox]
    ]
  }
];

// Real AdminDashboard tab ids (adminSections minus 'home', which leaves
// the panel, and minus 'install-app', which is an action, not a tab).
// Only these may ever be written to sr_admin_active_tab or
// dispatched to the dashboard — any other value strands the panel on
// its "section is not available" fallback and poisons the saved tab
// for every later visit. Note the "Admin Panel" menu item carries the
// id 'dashboard': it opens the Admin Dashboard overview tab.
const ADMIN_TAB_IDS = new Set(
  adminSections.flatMap((sec) => sec.items.map(([id]) => id)).filter((id) => id !== 'home' && id !== 'install-app')
);

export default function MainNavigation({ activePage, isLoggedIn, userRole, user, onNavigate, onOpenAuth, onLogout, logoUrl }) {
  const [open, setOpen] = useState(false);
  // Desktop sidebar collapse (dashboard views only). The content areas
  // pad themselves with lg:pl-[var(--sr-sb-offset)] — collapsing sets
  // the variable to 0 so the content smoothly takes the full width.
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('sr_sidebar_collapsed') === '1'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('sr_sidebar_collapsed', collapsed ? '1' : '0'); } catch {}
    document.documentElement.style.setProperty('--sr-sb-offset', collapsed ? '0rem' : '18rem');
  }, [collapsed]);
  const [activeSubtab, setActiveSubtab] = useState(() => {
    try {
      return localStorage.getItem(userRole === 'admin' ? 'sr_admin_active_tab' : 'sr_user_active_tab') || (userRole === 'admin' ? 'withdrawals' : 'dashboard');
    } catch {
      return userRole === 'admin' ? 'withdrawals' : 'dashboard';
    }
  });
  const isAdminView = isLoggedIn && userRole === 'admin' && (activePage === 'admin' || activePage === 'dashboard');
  const isUserView = isLoggedIn && !isAdminView && activePage === 'dashboard';
  const desktopSidebar = isAdminView || isUserView;
  const items = isAdminView ? null : isUserView ? userItems : getNavPublicItems(isLoggedIn, userRole);
  const sections = isAdminView ? adminSections : null;
  // "Install App" hides itself once the app is known to be installed
  // on this device (Noman's rule: installed → no button, not
  // installed → button shows).
  const appInstalled = useAppInstalled();
  const visibleItems = appInstalled && items ? items.filter(([id]) => id !== 'install-app') : items;
  const visibleSections = appInstalled && sections
    ? sections.map((sec) => ({ ...sec, items: sec.items.filter(([id]) => id !== 'install-app') }))
    : sections;
  const activeId = isAdminView || isUserView ? activeSubtab : activePage;

  const [showNav, setShowNav] = useState(true);
  const [lastScrollY, setLastScrollY] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      if (currentScrollY < 30) {
        setShowNav(true);
      } else if (currentScrollY > lastScrollY && currentScrollY > 70) {
        setShowNav(false);
      } else if (currentScrollY < lastScrollY) {
        setShowNav(true);
      }
      setLastScrollY(currentScrollY);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [lastScrollY]);
  useEffect(() => {
    const toggle = () => setOpen((value) => !value);
    window.addEventListener('sr:toggle-nav', toggle);
    return () => window.removeEventListener('sr:toggle-nav', toggle);
  }, []);
  useEffect(() => {
    const close = (event) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);


  useEffect(() => { setOpen(false); }, [activePage, userRole]);
  useEffect(() => {
    const sync = (event) => { if (event.detail?.tab) setActiveSubtab(event.detail.tab); };
    window.addEventListener('sr:navigate-admin-tab', sync);
    window.addEventListener('sr:navigate-dashboard-tab', sync);
    return () => { window.removeEventListener('sr:navigate-admin-tab', sync); window.removeEventListener('sr:navigate-dashboard-tab', sync); };
  }, []);
  useEffect(() => {
    document.body.classList.toggle('sr-menu-locked', open);
    return () => document.body.classList.remove('sr-menu-locked');
  }, [open]);

  // APK popup visibility — opened ONLY by the "Install App" click
  // below (direct state, no window events), and the popup itself
  // downloads nothing until its Download button is tapped.
  const [apkOpen, setApkOpen] = useState(false);

  const navigate = (id) => {
    setOpen(false);
    if (id === 'install-app') {
      // Not a page. Android: open the APK popup (it checks for an
      // existing install, then offers a Download button). Everywhere
      // else: the PWA install prompt / instructions modal.
      if (isAndroidDevice()) {
        setApkOpen(true);
      } else {
        promptInstall();
      }
      return;
    }
    if (id === 'home') {
      onNavigate('home');
      return;
    }
    // The "Admin Panel" menu item (id 'dashboard') needs no special
    // case: in admin view the generic branch below stores/dispatches it
    // like any other tab, and AdminDashboard renders the Admin
    // Dashboard overview for it — the same screen the hamburger menu's
    // "Admin Panel" entry opens on panel entry.
    // Safety net: inside the admin panel only real dashboard tab ids
    // may be stored/dispatched. Anything else becomes the panel's home
    // tab ('dashboard') instead of poisoning the saved tab and
    // stranding the dashboard on its fallback screen.
    if (isAdminView && !ADMIN_TAB_IDS.has(id)) id = 'dashboard';
    setActiveSubtab(id);
    if (isAdminView) {
      localStorage.setItem('sr_admin_active_tab', id);
      window.dispatchEvent(new CustomEvent('sr:navigate-admin-tab', { detail: { tab: id } }));
    } else if (isUserView) {
      localStorage.setItem('sr_user_active_tab', id);
      window.dispatchEvent(new CustomEvent('sr:navigate-dashboard-tab', { detail: { tab: id } }));
    } else onNavigate(id);
  };

  const menu = useMemo(() => visibleItems ? visibleItems.map(([id, label, Icon]) => ({ id, label, Icon })) : [], [visibleItems]);
  const menuBtn = (id, label, Icon) => {
    const isActive = activeId === id;
    return (
      <button
        key={String(id)}
        type="button"
        onClick={() => navigate(id)}
        className={`sr-menu-item btn-neu-clay flex w-full min-w-0 items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-[11px] font-bold transition-all duration-200 ${
          isActive
            ? 'btn-neu-clay-active'
            : 'text-slate-300 bg-slate-900/60 hover:bg-slate-800/80 hover:text-cyan-300 border border-slate-800 hover:border-cyan-500/40'
        }`}
      >
        <span className="flex min-w-0 items-center gap-3">
          <Icon className={`h-4 w-4 shrink-0 transition-transform duration-200 ${isActive ? 'text-white stroke-[2.5]' : 'text-cyan-400'}`} />
          <span className="min-w-0 truncate">{label}</span>
        </span>
        <ChevronRight className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${isActive ? 'text-white translate-x-0.5' : 'text-slate-500'}`} />
      </button>
    );
  };
  const brandMark = (imgClass = 'h-10 w-auto max-w-[150px]') => logoUrl === null
    ? <span className="block h-10 w-[120px]" aria-hidden="true" />
    : logoUrl
    ? <img src={logoUrl} alt="SR Investment" className={`${imgClass} object-contain`} />
    : (<span className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-end justify-center gap-1 rounded-xl bg-gradient-to-tr from-cyan-400 via-sky-500 to-blue-600 p-2 shadow-lg shadow-cyan-500/30"><i className="h-2 w-1 bg-slate-950 rounded-xs" /><i className="h-4 w-1 bg-slate-950 rounded-xs" /><i className="h-5 w-1 bg-slate-950 rounded-xs" /></span>
        <span className="flex flex-col whitespace-nowrap"><span className="text-sm font-black text-white leading-tight">SR <b className="text-cyan-400">INVESTMENT</b></span><span className="text-[9px] font-bold text-cyan-300/80 uppercase tracking-widest">3D Neumorphic Portal</span></span>
      </span>);
  const panel = (
    <div className="flex h-full w-full flex-col gap-4 p-3.5">
      <div className="flex items-center justify-between gap-4 border-b border-cyan-500/20 pb-3">
        <button type="button" onClick={() => navigate(isAdminView ? 'dashboard' : 'home')} className="flex min-w-0 items-center gap-2.5 text-left group">
          {brandMark('h-10 w-auto max-w-[140px]')}
        </button>
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" aria-label="Collapse sidebar" title="Collapse sidebar" onClick={() => setCollapsed(true)} className="btn-neu-clay hidden lg:flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800/80 border border-cyan-500/30 text-slate-300 hover:text-white cursor-pointer"><PanelLeftClose className="h-[18px] w-[18px]" /></button>
          <button type="button" aria-label="Close navigation" onClick={() => setOpen(false)} className="sr-touch-target btn-neu-clay flex items-center justify-center rounded-xl bg-slate-800/80 border border-cyan-500/30 text-slate-300 hover:text-white lg:hidden"><X className="h-5 w-5" /></button>
        </div>
      </div>
      <nav className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
        {visibleSections ? visibleSections.map((sec, idx) => (
          <div key={idx} className="space-y-1.5">
            <p className="px-3 pt-2 pb-1 text-[10px] font-black uppercase tracking-widest text-cyan-400/90">{sec.title}</p>
            {sec.items.map(([id, label, Icon]) => menuBtn(id, label, Icon))}
          </div>
        )) : menu.map(({ id, label, Icon }) => menuBtn(id, label, Icon))}
      </nav>
      <div className="shrink-0 space-y-2 border-t border-cyan-500/20 pt-3">
        {!isLoggedIn && <button type="button" onClick={() => { setOpen(false); onOpenAuth('login'); }} className="btn-neu-clay w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-xs font-black text-white shadow-lg shadow-cyan-500/25">Login / Register</button>}
        {isLoggedIn && <button type="button" onClick={onLogout} className="btn-neu-clay flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/25"><LogOut className="h-4 w-4" />Logout</button>}
      </div>
    </div>
  );

  return <>
        {desktopSidebar ? <aside className={`sr-main-nav-desktop clay-sidebar fixed inset-y-0 left-0 z-50 hidden w-64 lg:block overflow-hidden transition-transform duration-300 ${collapsed ? 'lg:-translate-x-full' : 'lg:translate-x-0'}`}>{panel}</aside> : <header className={`sr-main-nav-public sticky top-0 z-50 border-b border-cyan-500/20 bg-slate-950/90 backdrop-blur-md transition-transform duration-300 ease-in-out ${showNav ? 'translate-y-0' : '-translate-y-full'}`}><div className="mx-auto flex min-h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8"><button type="button" onClick={() => navigate('home')} className="shrink-0 min-w-0 flex items-center" aria-label="SR Investment — home">{brandMark('h-10 w-auto max-w-[140px]')}</button><nav className="hidden items-center gap-2 lg:flex">{menu.map(({ id, label, Icon }) => <button key={String(id)} type="button" onClick={() => navigate(id)} className={`btn-neu-clay flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all duration-200 ${activeId === id ? 'btn-neu-clay-active' : 'text-slate-300 hover:bg-slate-800/80 hover:text-cyan-300'}`}>{Icon && <Icon className={`h-3.5 w-3.5 ${activeId === id ? 'text-white' : 'text-cyan-400'}`} />}{String(label)}</button>)}</nav><div className="hidden shrink-0 lg:block">{isLoggedIn ? <button type="button" onClick={onLogout} className="btn-neu-clay rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/25">Logout</button> : <button type="button" onClick={() => onOpenAuth('login')} className="btn-neu-clay rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-black text-white shadow-md shadow-cyan-500/25">Login</button>}</div><button type="button" aria-label={open ? "Close main navigation" : "Open main navigation"} aria-expanded={open} onClick={() => setOpen(!open)} className="sr-touch-target flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-400/50 bg-slate-900/95 text-cyan-400 shadow-lg backdrop-blur transition-all active:scale-95 lg:hidden cursor-pointer">{open ? <X className="h-6 w-6 stroke-[2.5]" /> : <Menu className="h-6 w-6 stroke-[2.5]" />}</button></div></header>}
    {desktopSidebar && collapsed && (
      <button type="button" aria-label="Open sidebar" title="Open sidebar" onClick={() => setCollapsed(false)} className="fixed left-0 top-16 z-50 hidden lg:flex items-center justify-center rounded-r-2xl border border-l-0 border-amber-300/70 bg-amber-400 px-1.5 py-3.5 text-slate-950 shadow-2xl shadow-amber-400/30 transition hover:bg-amber-300 cursor-pointer">
        <PanelLeftOpen className="h-5 w-5" />
      </button>
    )}
    <button type="button" aria-label="Close main navigation" onClick={() => setOpen(false)} className={`sr-main-nav-backdrop fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-sm ${open ? 'is-open' : ''}`} />
    <aside className={`sr-main-nav-drawer clay-sidebar fixed inset-y-0 left-0 z-[65] w-[86vw] max-w-[330px] shadow-2xl overflow-hidden ${open ? 'is-open' : ''}`}>{panel}</aside>
    <InstallHelpModal />
    <InstallProgressModal />
    <ApkDownloadModal open={apkOpen} onClose={() => setApkOpen(false)} />
  </>;
}
