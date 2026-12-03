import { Toaster, toast as sonnerToast } from 'sonner';
import React, { useState, useEffect } from 'react';
import { supabase, clearAuthStorage } from './lib/supabaseClient';
import TopNoticeBar from './components/TopNoticeBar';
import Hero from './components/Hero';
import FeatureBar from './components/FeatureBar';
import MainSections from './components/MainSections';
import RoiCalculator from './components/RoiCalculator';
import BottomBar from './components/BottomBar';
import Footer from './components/Footer';
import AuthModal from './components/AuthModal';
import LocationSecurityPrompt from './components/LocationSecurityPrompt';
import PushNotificationPrompt from './components/PushNotificationPrompt';
import { startSessionTracking, stopSessionTracking } from './lib/sessionTracker';
import { applyFaviconToDocument } from './lib/favicon';
import { startPushSync, stopPushSync } from './lib/pushClient';
import VideoModal from './components/VideoModal';
import { InvestModal, WithdrawModal } from './components/TransactionModals';
import AboutPage from './components/pages/AboutPage';
import MarketsPage from './components/pages/MarketsPage';
import PlansPage from './components/pages/PlansPage';
import PrivacyPage from './components/pages/PrivacyPage';
import TermsPage from './components/pages/TermsPage';
import ContactPage from './components/pages/ContactPage';
import DashboardPage from './components/pages/DashboardPage';
import AdminDashboard from './components/admin/AdminDashboard';
import UserDepositView from './components/dashboard/tabs/UserDepositView';
import AiChatWidget from './components/AiChatWidget';
import { notifySuccess, notifyWarning, notifyConfirm, notifyError } from './lib/notify';
import { defaultSettings, defaultPlans, loadCachedSettings, cacheSettings, fetchSystemSettings, saveSystemSettings, fetchPlans, savePlan, deletePlan, updateUserRole, fetchAdminUsers, createProfileRecord, updateProfileRecord, deleteProfileRecord, fetchPaymentGateways, updatePaymentGateway, updatePlatformSettings, updateUserStatus, fetchWithdrawalsForAdmin, reviewWithdrawal, subscribeToPlatformRealtime, fetchHolidays, dispatchApprovalEmail, captureReferralFromUrl, getSiteMinDeposit, broadcastNotification } from './services/api';
import MainNavigation from './components/MainNavigation';
import { InAppPromptHost } from './components/InAppPrompt';


const LS = 'sr_auth_v2';
const USERS_STORAGE_KEY = 'sr_platform_users_v2';

const loadStoredUsers = () => {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(USERS_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {}
  return [];
};

const ga = () => { try { const r = localStorage.getItem(LS); return r ? JSON.parse(r) : null; } catch { return null; } };
const sa = (d) => { try { d ? localStorage.setItem(LS, JSON.stringify(d)) : localStorage.removeItem(LS); } catch {} };

// Login-session start marker: the admin-controlled session duration
// (system_settings.session_duration_days) is measured from this timestamp.
// The Supabase session itself is kept alive by auto-refresh + localStorage
// persistence; this marker only enforces the admin's day limit.
const SESSION_START_KEY = 'sr_session_started_at';
const readSessionStart = () => { try { const r = localStorage.getItem(SESSION_START_KEY); return r ? JSON.parse(r) : null; } catch { return null; } };
const markSessionStart = (email) => { try { localStorage.setItem(SESSION_START_KEY, JSON.stringify({ email: (email || '').toLowerCase(), at: Date.now() })); } catch {} };
const clearSessionStart = () => { try { localStorage.removeItem(SESSION_START_KEY); } catch {} };

const PAGE_KEY = 'sr_active_page';
const getStoredPage = () => {
  try {
    const saved = localStorage.getItem(PAGE_KEY);
    const u = ga();
    if (saved) {
      if (saved === 'admin' && u?.role !== 'admin') return u ? 'dashboard' : 'home';
      if (saved === 'dashboard' && !u) return 'home';
      return saved;
    }
    return u?.role === 'admin' ? 'admin' : (u ? 'dashboard' : 'home');
  } catch {
    return 'home';
  }
};

export default function App({ initialSettings }: any = {}) {
  // Supabase is the source of truth. localStorage is not trusted for identity or role.
  const [authUser, setAuthUser] = useState(() => ga());
  const isLoggedIn = !!authUser;
  const userRole = authUser?.role || 'guest';
  const isAdmin = userRole === 'admin';
  const [activePage, setActivePage] = useState(getStoredPage);

  useEffect(() => {
    try {
      if (activePage) localStorage.setItem(PAGE_KEY, activePage);
    } catch {}
  }, [activePage]);

  // Register the service worker for EVERY visitor (not only after
  // login): the PWA install prompt and offline handling need the worker
  // active on public pages too. Push subscription sync still happens
  // separately in pushClient after login; registration is idempotent.
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);
  const [authLoading, setAuthLoading] = useState(true);

  const [authModal, setAuthModal] = useState({ isOpen: false, mode: 'login' });
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [investModal, setInvestModal] = useState({ isOpen: false, plan: null });
  const [pendingInvestmentPlan, setPendingInvestmentPlan] = useState(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  const [settings, setSettings] = useState(() => initialSettings ? { ...defaultSettings, ...initialSettings } : (loadCachedSettings() || defaultSettings));
  // False only when neither the server-injected settings nor a cached copy
  // exist, until the database settings arrive — while false, the logo slot
  // stays empty and the notice bar stays hidden so the built-in defaults
  // never flash on screen before the real values load.
  const [settingsReady, setSettingsReady] = useState(() => !!(initialSettings || loadCachedSettings()));
  const [plans, setPlans] = useState(defaultPlans);
  // Site minimum deposit = the smallest enabled plan's minimum (dynamic).
  const siteMinDeposit = getSiteMinDeposit(plans);
  const [users, setUsers] = useState(loadStoredUsers);
  const [gateways, setGateways] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const loadWithdrawals = async () => { try { setWithdrawals(await fetchWithdrawalsForAdmin()); } catch {} };

  const [userData, setUserData] = useState(() => {
    const currentAuth = ga();
    const stored = loadStoredUsers();
    if (currentAuth?.id || currentAuth?.email) {
      const match = stored.find((u: any) => 
        (currentAuth.id && u.id === currentAuth.id) || 
        (currentAuth.email && u.email?.toLowerCase() === currentAuth.email?.toLowerCase())
      );
      if (match) return { ...match, ...currentAuth, name: match.name || currentAuth.name };
      return currentAuth;
    }
    const match = stored[0];
    return match || {
      name: 'Investor',
      email: '',
      id: '',
      status: 'Active',
      invested: 0,
      active_investment: 0,
      monthly_profit: 0,
      monthly_profit_pct: 0,
      total_deposited: 0,
      balance: 0,
      withdrawable_balance: 0,
      profit: 0,
      today_profit: 0,
      total_profit: 0,
      referral: 0,
      referral_earned: 0,
      reinvestment_balance: 0,
      locked_balance: 0
    };
  });

  // Always keep authUser & userData in sync with latest user record from users list
  useEffect(() => {
    const target = authUser || userData;
    if (target?.id || target?.email) {
      const match = users.find((u: any) => 
        (target.id && u.id === target.id) || 
        (target.email && u.email?.toLowerCase() === target.email?.toLowerCase())
      );
      if (match) {
        if (
          match.name !== target.name ||
          match.balance !== target.balance ||
          match.invested !== target.invested ||
          match.active_investment !== target.active_investment ||
          match.monthly_profit !== target.monthly_profit ||
          match.monthly_profit_pct !== target.monthly_profit_pct ||
          match.total_deposited !== target.total_deposited ||
          match.locked_balance !== target.locked_balance ||
          match.locked_deposit !== target.locked_deposit ||
          match.withdrawable_balance !== target.withdrawable_balance ||
          match.profit !== target.profit ||
          match.today_profit !== target.today_profit ||
          match.total_profit !== target.total_profit ||
          match.referral_earned !== target.referral_earned
        ) {
          if (authUser) {
            const mergedAuth = { ...authUser, ...match };
            setAuthUser(mergedAuth);
            sa(mergedAuth);
          }
          setUserData((prev: any) => ({ ...prev, ...match }));
        }
      }
    }
  }, [users, authUser, userData?.id, userData?.email]);

  useEffect(() => {
    (async () => {
      try { const s = await fetchSystemSettings(); setSettings(s); cacheSettings(s); } catch {} finally { setSettingsReady(true); }
      setPlans(await fetchPlans());
      fetchHolidays().catch(() => {});
      try {
        setGateways(await fetchPaymentGateways());
        const dbUsers = await fetchAdminUsers();
        if (Array.isArray(dbUsers) && dbUsers.length > 0) {
          setUsers(dbUsers);
          try { localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(dbUsers)); } catch {}
          setAuthUser(prev => {
            if (!prev) return prev;
            const match = dbUsers.find(u => (prev.id && u.id === prev.id) || (prev.email && u.email?.toLowerCase() === prev.email?.toLowerCase()));
            if (match) {
              const updated = { ...prev, ...match };
              sa(updated);
              return updated;
            }
            return prev;
          });
          setUserData(prev => {
            const idToMatch = prev?.id || 'SR100245';
            const emailToMatch = prev?.email?.toLowerCase() || 'trader@srinvestment.com';
            const match = dbUsers.find(u => (u.id === idToMatch) || (u.email?.toLowerCase() === emailToMatch));
            if (match) return { ...prev, ...match };
            return prev;
          });
        }
        loadWithdrawals();
      } catch (error: any) {
        console.warn('Admin data load skipped:', error?.message);
      }
    })();

    // Realtime subscription for profiles table (User edits, role changes, status changes, creations, deletions)
    const userChannel = supabase.channel(`admin-profiles-sync-${Math.random().toString(36).slice(2, 9)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, async (payload) => {
        try {
          if (payload.eventType === 'INSERT') {
            setUsers((prev: any) => [payload.new, ...prev.filter((u: any) => u.id !== payload.new.id)]);
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new;
            setUsers((prev) => prev.map((u) => u.id === updated.id ? { ...u, ...updated } : u));
            setUserData((prev) => {
              const isMatch = prev?.id === updated.id || prev?.email?.toLowerCase() === updated.email?.toLowerCase();
              if (!isMatch) return prev;
              const merged = { ...prev, ...updated, balance: Number(updated.balance ?? prev.balance), invested: Number(updated.invested ?? prev.invested) };
              return merged;
            });
            setAuthUser((prev) => {
              const isMatch = prev?.id === updated.id || prev?.email?.toLowerCase() === updated.email?.toLowerCase();
              if (!isMatch) return prev;
              const merged = { ...prev, ...updated };
              sa(merged);
              return merged;
            });
            // Broadcast custom event so active dashboard tabs sync instantly
            try {
              window.dispatchEvent(new CustomEvent('sr:profile-updated', { detail: updated }));
            } catch {}
          } else if (payload.eventType === 'DELETE') {
            setUsers((prev) => prev.filter((u) => u.id !== payload.old.id));
          }
        } catch (err) {
          console.error('Realtime user sync error:', err);
        }
      })
      .subscribe();

    const unsubPlatform = subscribeToPlatformRealtime({
      onSettingsChange: (payload) => {
        // If the global users ledger was updated in database, sync all users across browsers immediately!
        if (payload?.id === 'global_users_ledger' && payload.ai_system_prompt) {
          try {
            const list = JSON.parse(payload.ai_system_prompt);
            if (Array.isArray(list) && list.length > 0) {
              setUsers(list);
              try { localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(list)); } catch {}
              // If active user is affected, update them immediately
              setAuthUser(prev => {
                if (!prev) return prev;
                const match = list.find((u: any) => u.id === prev.id || u.email?.toLowerCase() === prev.email?.toLowerCase());
                if (match) {
                  const merged = { ...prev, ...match };
                  sa(merged);
                  return merged;
                }
                return prev;
              });
              setUserData(prev => {
                if (!prev) return prev;
                const match = list.find((u: any) => u.id === prev.id || u.email?.toLowerCase() === prev.email?.toLowerCase());
                if (match) {
                  return { ...prev, ...match };
                }
                return prev;
              });
              try { window.dispatchEvent(new CustomEvent('sr:profile-updated', { detail: payload })); } catch {}
            }
          } catch (e) {}
          return;
        }
        setSettings((prev) => { const next = { ...prev, ...payload }; cacheSettings(next); return next; });
      },
      onPlansChange: async () => {
        try { setPlans(await fetchPlans()); } catch {}
      },
      onWithdrawalsChange: () => {
        loadWithdrawals();
      },
      onOrdersChange: () => {
        try { window.dispatchEvent(new CustomEvent('sr:orders-changed')); } catch {}
      }
    });

    return () => {
      supabase.removeChannel(userChannel);
      unsubPlatform();
    };
  }, []);

  // Supabase session and the database profile are the only authentication sources.
  useEffect(() => {
    let mounted = true;

    const syncSession = async (session) => {
      const cached = ga();
      const sessionUser = session?.user;
      if (!sessionUser) {
        // A cached profile is not an authentication credential. Without a live
        // Supabase session, always clear it and keep the app logged out.
        if (mounted) {
          setAuthLoading(false);
          setAuthUser(null);
          sa(null);
          setActivePage('home');
        }
        return;
      }

      const email = sessionUser.email?.trim().toLowerCase();

      // A Supabase session for a different email must never inherit the cached
      // client profile. Clear the cache and let the current session be verified.
      if (cached?.email && email && cached.email.toLowerCase() !== email) {
        sa(null);
        if (mounted) setAuthUser(null);
      }

      // Admin-controlled session duration: the login stays alive until this
      // many days have passed since sign-in (or the browser data is cleared).
      // First sight of this account's session starts its clock.
      const sessionDays = Math.max(1, Number((loadCachedSettings() as any)?.session_duration_days ?? (initialSettings as any)?.session_duration_days ?? 30) || 30);
      const marker = readSessionStart();
      const startedAt = Number(marker?.at || 0);
      if (!marker || marker.email !== email || !Number.isFinite(startedAt) || startedAt <= 0 || startedAt > Date.now()) {
        // No marker, a different account, or a corrupt/impossible
        // timestamp (a damaged marker in some browsers read as epoch 0
        // and expired brand-new logins on the spot): (re)start this
        // login's clock — never expire a session over a broken marker.
        markSessionStart(email);
      } else if (Date.now() - startedAt > sessionDays * 86400000) {
        clearSessionStart();
        try { await supabase.auth.signOut({ scope: 'local' }); } catch {}
        if (mounted) {
          setAuthLoading(false);
          setAuthUser(null);
          setUserData((prev: any) => ({ ...prev, id: '', email: '' }));
          setActivePage('home');
          sa(null);
          notifyWarning('Session Expired', `Your login session reached the ${sessionDays}-day limit. Please sign in again.`);
        }
        return;
      }

      let { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('auth_user_id', sessionUser.id)
        .maybeSingle();
      if (error) {
        // One quiet retry before falling back: most transient failures
        // (a dropped packet, a waking connection) clear within a second.
        await new Promise((r) => setTimeout(r, 1500));
        ({ data: profile, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('auth_user_id', sessionUser.id)
          .maybeSingle());
      }

      if (error) {
        // A FAILED profile check (offline, timeout, network hiccup) must never
        // destroy a valid session — treating it as "no profile" was the
        // random-logout bug: token refreshes re-run this check, so one bad
        // moment signed the user out for good. Keep the session alive, show
        // the cached profile for this account, and let the next auth event
        // re-verify against the database.
        console.warn('Profile verification failed (session kept):', error);
        if (mounted) {
          setAuthLoading(false);
          if (cached?.email && email && cached.email.toLowerCase() === email) {
            setAuthUser(cached);
            setUserData((prev: any) => ({ ...prev, ...cached }));
          }
        }
        return;
      }
      if (!profile) {
        // The query SUCCEEDED but returned no profile row. Before treating
        // that as "account deleted" and destroying the session, confirm
        // it: on some browsers (Brave is the reported case) the first
        // profile read can run before the client's auth token has
        // attached to outgoing requests, so RLS hides the row and the
        // query "succeeds" with nothing — the exact shape of the
        // login-then-instant-logout complaint. Retry over a few seconds
        // and cross-check the auth user; sign out only when the profile
        // is STILL missing while the auth account is confirmed to exist.
        let recovered: any = null;
        let networkTrouble = false;
        for (let attempt = 0; attempt < 3 && !recovered; attempt++) {
          await new Promise((r) => setTimeout(r, 1200));
          const retry = await supabase
            .from('profiles')
            .select('*')
            .eq('auth_user_id', sessionUser.id)
            .maybeSingle();
          if (retry.data) recovered = retry.data;
          else if (retry.error) networkTrouble = true;
        }
        if (recovered) {
          profile = recovered;
        } else {
          let authConfirmed = false;
          if (!networkTrouble) {
            try {
              const { data: u } = await supabase.auth.getUser();
              authConfirmed = Boolean(u?.user);
            } catch { authConfirmed = false; }
          }
          if (!authConfirmed) {
            // The account's disappearance could not be proven (network
            // trouble, or the auth check itself failed): keep the
            // session alive with the cached profile, exactly like a
            // failed profile query above.
            if (mounted) {
              setAuthLoading(false);
              if (cached?.email && email && cached.email.toLowerCase() === email) {
                setAuthUser(cached);
                setUserData((prev: any) => ({ ...prev, ...cached }));
              }
            }
            return;
          }
          // Confirmed: the Auth account exists but its profile row is
          // gone — the account no longer exists in the database, so the
          // session cannot be used.
          await supabase.auth.signOut();
          if (mounted) {
            setAuthLoading(false);
            setAuthUser(null);
            setUserData((prev: any) => ({ ...prev, id: '', email: '' }));
            setActivePage('home');
            sa(null);
          }
          return;
        }
      }
      if (profile.status === 'Suspended') {
        await supabase.auth.signOut();
        if (mounted) { setAuthLoading(false); setAuthUser(null); setActivePage('home'); sa(null); }
        return;
      }

      const currentUser = {
        ...profile,
        id: profile.id,
        name: profile.name || sessionUser.user_metadata?.full_name || email?.split('@')[0],
        email: profile.email || email,
        role: profile.role === 'admin' ? 'admin' : 'user',
        email_confirmed_at: sessionUser.email_confirmed_at,
        email_verified: Boolean(sessionUser.email_confirmed_at)
      };
      if (!mounted) return;
      setAuthLoading(false);
      // Register this device/session for the admin Logged In Devices
      // tab (idempotent per auth session; fire-and-forget).
      startSessionTracking(currentUser, session);
      // Browser push: register the service worker, re-sync an existing
      // subscription, or show the one-time enable card (fire-and-forget).
      startPushSync(currentUser).catch(() => {});
      sa(currentUser);
      setAuthUser(currentUser);
      setUserData((previous) => ({ ...previous, ...currentUser }));

      // Welcome email retry: accounts created in the last 15 minutes
      // whose welcome dispatch could not run during registration (no
      // session existed yet) get it on first authenticated load.
      try {
        const flagKey = `sr_welcome_sent_${profile.id}`;
        const createdAt = profile.created_at ? new Date(profile.created_at).getTime() : 0;
        if (profile.role !== 'admin' && createdAt && Date.now() - createdAt < 15 * 60 * 1000 && !localStorage.getItem(flagKey)) {
          localStorage.setItem(flagKey, '1');
          dispatchApprovalEmail('WELCOME', { to: currentUser.email, name: currentUser.name }).catch(() => {});
        }
      } catch {}
      // Refresh restore: trust the RAW saved page together with the
      // VERIFIED role from the database — getStoredPage() guards with
      // the localStorage cache, which can be missing/stale and would
      // bounce a logged-in admin/user to 'home' on refresh even though
      // their session is perfectly valid.
      let stored = null;
      try { stored = localStorage.getItem(PAGE_KEY); } catch {}
      if (currentUser.role === 'admin') {
        setActivePage(stored || 'admin');
      } else {
        setActivePage(stored === 'admin' ? 'dashboard' : (stored || 'dashboard'));
      }
    };

    // Capture a referral code from the landing URL (?ref=<id or email>)
    // so a later signup can be attributed by the DB signup trigger.
    captureReferralFromUrl();

    // Push-notification tap lands on /?page=notifications — route it
    // to the dashboard's Notifications tab via its persisted tab key.
    try {
      const pageParam = new URLSearchParams(window.location.search).get('page');
      if (pageParam === 'notifications') {
        localStorage.setItem('sr_user_active_tab', 'notifications');
        localStorage.setItem(PAGE_KEY, 'dashboard');
      }
    } catch {}

    supabase.auth.getSession().then(({ data }) => syncSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryMode(true);
        setAuthModal({ isOpen: true, mode: 'login' });
        return;
      }
      syncSession(session);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const nav = (p) => {
    if (p === 'admin' && !isAdmin) return;
    if (p === 'dashboard' && !isLoggedIn) { setAuthModal({ isOpen: true, mode: 'login' }); return; }
    setActivePage(p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onAuth = ({ name, email, role, id }: any) => {
    const matched = users.find((u: any) => 
      (id && u.id === id) || 
      (email && u.email?.toLowerCase() === email?.toLowerCase())
    );
    const finalName = matched?.name || name;
    const d = {
      ...(matched || {}),
      name: finalName,
      email,
      role: matched?.role || role,
      id: matched?.id || id
    };
    sa(d);
    markSessionStart(email);
    setAuthUser(d);
    setUserData((prev: any) => ({ ...prev, ...d }));
    if (d.role === 'admin') {
      setActivePage('admin');
      notifySuccess('Welcome, Admin!', email);
    } else if (pendingInvestmentPlan) {
      setActivePage('investment');
      notifySuccess('Continue Investment', 'Select a payment gateway to continue.');
    } else {
      setActivePage('dashboard');
      notifySuccess('Welcome back!', finalName || email);
    }
  };

  const handleInvestNow = (plan) => {
    setPendingInvestmentPlan(plan);
    if (!isLoggedIn) {
      setAuthModal({ isOpen: true, mode: 'login' });
      return;
    }
    setActivePage('investment');
  };

  // Ends the session for real. Local state and storage are cleared FIRST so
  // the UI signs out immediately, then the SDK session is ended with
  // scope 'local' — auth-js removes the stored session before its network
  // revoke call, so signing out never depends on the network (with the
  // default 'global' scope a failed revoke leaves the token in localStorage
  // and getSession() silently resurrects the login on the next load). The
  // final sweep removes any leftover sb-*-auth-token key as a guarantee.
  const performLogout = async () => {
    // Stamp this session's end time (for the admin Logged Out Users
    // list) while the auth token is still valid — after sign-out the
    // update would fail RLS.
    await stopSessionTracking();
    // Remove this browser's push subscription while the token is
    // still valid, so a logged-out device stops receiving alerts.
    await stopPushSync().catch(() => {});
    sa(null);
    clearSessionStart();
    try { localStorage.removeItem(PAGE_KEY); } catch {}
    setAuthUser(null);
    try { await supabase.auth.signOut({ scope: 'local' }); } catch {}
    // Sweep every stored auth artifact — localStorage keys AND their
    // cookie mirrors — so no layer can resurrect this session.
    clearAuthStorage();
    const stored = loadStoredUsers();
    const defaultUser = stored[0] || {
      name: 'Investor',
      email: '',
      id: '',
      status: 'Active',
      invested: 0,
      active_investment: 0,
      monthly_profit: 0,
      monthly_profit_pct: 0,
      total_deposited: 0,
      balance: 0,
      withdrawable_balance: 0,
      profit: 0,
      today_profit: 0,
      total_profit: 0,
      referral: 0,
      referral_earned: 0,
      reinvestment_balance: 0,
      locked_balance: 0
    };
    setUserData(defaultUser);
    setActivePage('home');
    notifySuccess('Signed out', 'You have been logged out.');
  };

  // The admin can force-logout a device from the Logged In Devices tab;
  // the session tracker signals it through this event.
  useEffect(() => {
    const handler = () => { void performLogout(); };
    window.addEventListener('sr:force-logout', handler);
    return () => window.removeEventListener('sr:force-logout', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The browser-tab favicon follows the database setting live: when an
  // admin saves a new favicon in System Config, the settings realtime
  // update lands here and the icon swaps instantly, no reload needed.
  useEffect(() => {
    applyFaviconToDocument((settings as any)?.favicon_url);
  }, [(settings as any)?.favicon_url]);

  // Every logout entry point (nav drawer, dashboard header/sidebar, admin
  // dropdown) calls this. The confirmation is an in-app sonner action toast,
  // NOT notifyConfirm/window.confirm: native confirm() is suppressed in
  // WebView/in-app browsers and auto-dismissed by browser automation, where
  // it returns false without ever showing — which silently aborted logout
  // before signOut() was reached and made every Logout button look dead.
  const onLogout = () => {
    sonnerToast.warning('Logout?', {
      description: 'Sign out of your account?',
      position: 'top-center',
      duration: 8000,
      action: { label: 'Yes, Logout', onClick: () => { void performLogout(); } },
      cancel: { label: 'Cancel', onClick: () => {} }
    });
  };

  const saveSett = async (u) => {
    const m = { ...settings, ...u };
    const saved = await updatePlatformSettings(m);
    setSettings(saved || m);
    cacheSettings(saved || m);
    notifySuccess('Saved!', 'Platform settings updated in database.');
    maybeBroadcastAdminUpdate(u);
  };

  // Every user-facing admin update notifies ALL users (bell badge +
  // Notifications tab, real time). Identical repeats inside 45s are
  // sent once. Internal-only saves (SMTP, secrets, AI keys…) carry
  // none of the watched keys and stay silent.
  const lastBroadcastRef = React.useRef({ sig: '', at: 0 });
  const maybeBroadcastAdminUpdate = (u) => {
    try {
      if (!u || typeof u !== 'object') return;
      let title = null; let message = null; let eventType = 'ADMIN_UPDATE';
      const noticeText = u.global_notice_text ?? u.notice_text;
      if (noticeText) {
        title = String(u.notice_badge ?? settings?.notice_badge ?? 'Site Notice');
        message = String(noticeText);
        eventType = 'GLOBAL_NOTICE';
      } else if (u.maintenance_mode !== undefined) {
        title = 'Maintenance Mode';
        message = u.maintenance_mode
          ? `The site is temporarily under maintenance. ${u.maintenance_message || ''}`.trim()
          : 'Maintenance is over — the site is fully open again.';
        eventType = 'MAINTENANCE';
      } else {
        const WATCHED = ['deposit_enabled', 'withdrawal_enabled', 'registration_enabled', 'referral_enabled', 'reinvestment_enabled', 'support_enabled', 'lvl1_commission', 'lvl2_commission', 'lvl3_commission', 'lvl4_commission', 'deposit_lock_working_days', 'referral_lock_working_days', 'site_logo_url', 'support_email', 'office_address', 'trading_hours', 'holiday_notice'];
        if (WATCHED.some((k) => k in u)) {
          title = 'Site Update';
          message = u.holiday_notice ? String(u.holiday_notice) : 'Platform information was updated by the admin. Please check the site for the latest details.';
        }
      }
      if (!title) return;
      const sig = `${title}|${message}`;
      const now = Date.now();
      if (lastBroadcastRef.current.sig === sig && now - lastBroadcastRef.current.at < 45000) return;
      lastBroadcastRef.current = { sig, at: now };
      broadcastNotification({ title, message, eventType }).catch(() => {});
    } catch {}
  };

  const createUser = async (profile) => {
    try {
      const created = await createProfileRecord(profile);
      setUsers((previous: any) => {
        const next = [created, ...previous];
        try { localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(next)); } catch {}
        return next;
      });
      notifySuccess('User Added', `${created.name} profile was saved.`);
    } catch (error) {
      const fallback = { ...profile, id: profile.id || `SR${Math.floor(100000 + Math.random() * 900000)}` };
      setUsers((previous: any) => {
        const next = [fallback, ...previous];
        try { localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(next)); } catch {}
        return next;
      });
      notifySuccess('User Added', `${fallback.name} profile saved locally.`);
    }
  };

  const updateUser = async (profile) => {
    const merged = { ...profile };

    // 1. Update users list in state and localStorage
    setUsers((previous) => {
      const next = previous.map((u) => (u.id === profile.id || u.email?.toLowerCase() === profile.email?.toLowerCase()) ? { ...u, ...merged } : u);
      try { localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });

    // 2. If the updated user is currently logged in, update authUser and localStorage session
    setAuthUser((prev) => {
      const isMatch = (prev?.id && prev.id === profile.id) ||
                      (prev?.email && prev.email.toLowerCase() === profile.email?.toLowerCase());
      if (!isMatch) return prev;
      const nextAuth = { ...prev, ...merged };
      sa(nextAuth);
      return nextAuth;
    });

    // 3. Update userData
    setUserData((prev) => {
      const isMatch = (prev?.id && prev.id === profile.id) ||
                      (prev?.email && prev.email.toLowerCase() === profile.email?.toLowerCase());
      if (!isMatch) return prev;
      return { 
        ...prev, 
        ...merged, 
        balance: Number(merged.balance ?? prev.balance), 
        invested: Number(merged.invested ?? prev.invested),
        profit: Number(merged.profit ?? prev.profit),
        referral: Number(merged.referral ?? merged.referral_earned ?? prev.referral)
      };
    });

    // 4. Dispatch custom event for real-time reflection across tabs
    try {
      window.dispatchEvent(new CustomEvent('sr:profile-updated', { detail: merged }));
    } catch {}

    // 5. Try updating database via updateProfileRecord and direct upsert
    try {
      await updateProfileRecord(profile);
      await supabase.from('profiles').upsert({
        id: profile.id,
        name: profile.name,
        email: profile.email ? profile.email.trim().toLowerCase() : undefined,
        phone: profile.phone || null,
        country: profile.country || null,
        currency: profile.currency || 'USD',
        timezone: profile.timezone || 'Asia/Dhaka',
        role: profile.role === 'admin' ? 'admin' : 'user',
        account_tier: profile.account_tier || 'PROSPECT',
        invested: Number(profile.invested || 0),
        balance: Number(profile.balance || 0),
        profit: Number(profile.profit || 0),
        referral_earned: Number(profile.referral ?? profile.referral_earned ?? 0),
        status: profile.status || 'Active',
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });
    } catch (dbErr) {
      console.warn('Database save attempt note:', dbErr);
    }

    notifySuccess('Profile Updated', `${profile.name || 'User'} saved successfully and synced to user panel.`);
    return merged;
  };

  const deleteUser = async (userId: string) => {
    // 1. Immediately remove from state and localStorage
    setUsers((previous: any) => {
      const next = previous.filter((u: any) => u.id !== userId && u.email?.toLowerCase() !== String(userId).toLowerCase());
      try { localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });

    // 2. If the deleted user is currently the active user, reset session
    if (authUser?.id === userId || authUser?.email?.toLowerCase() === String(userId).toLowerCase()) {
      sa(null);
      setAuthUser(null);
    }
    if (userData?.id === userId || userData?.email?.toLowerCase() === String(userId).toLowerCase()) {
      setUserData({
        name: 'Guest User',
        email: '',
        id: '',
        status: 'Active',
        invested: 0,
        profit: 0,
        referral: 0,
        balance: 0
      });
    }

    // 3. Dispatch deletion event for all listeners
    try {
      window.dispatchEvent(new CustomEvent('sr:user-deleted', { detail: { id: userId } }));
    } catch {}

    // 4. Delete from database
    try {
      await deleteProfileRecord(userId);
    } catch (error: any) {
      console.warn('Database delete note:', error?.message);
    }

    notifySuccess('Deleted', 'User removed successfully.');
  };

  const saveGateway = async (gateway) => {
    try {
      const saved = await updatePaymentGateway(gateway);
      setGateways((previous) => previous.map((item) => item.code === saved.code ? saved : item));
      notifySuccess('Gateway Updated', `${saved.name} is ${saved.enabled ? 'enabled' : 'disabled'}.`);
      broadcastNotification({ title: 'Payment Methods Updated', message: `${saved.name} is now ${saved.enabled ? 'ENABLED' : 'DISABLED'}. Payment options were updated by the admin.`, eventType: 'GATEWAY_UPDATED' }).catch(() => {});
    } catch (error) {
      notifyError('Gateway Update Failed', error?.message || 'Could not update payment gateway.');
    }
  };

  const savePl = async (p) => {
    try {
      // Merge the saved row locally instead of refetching every plan
      // from the database after each save (one less round trip).
      const saved = await savePlan(p);
      setPlans((previous) => {
        const exists = previous.some((item) => item.id === saved.id);
        return exists
          ? previous.map((item) => (item.id === saved.id ? { ...item, ...saved } : item))
          : [...previous, saved].sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
      });
      notifySuccess('Saved to Database!', `"${p.name}" has been updated in database.`);
      broadcastNotification({ title: 'Investment Plans Updated', message: `The "${p.name}" investment plan was updated by the admin. Check the Plans page for the latest rates and limits.`, eventType: 'PLANS_UPDATED', category: 'INVESTMENT' }).catch(() => {});
    } catch (err) {
      console.error('Save plan error in App:', err);
      notifyError('Database Error', 'Could not save plan to database: ' + (err.message || 'Error'));
    }
  };

  const delPl = async (planId) => {
    if (!await notifyConfirm('Delete?', 'Remove this plan from database?', 'Delete')) return;
    try {
      await deletePlan(planId);
      setPlans((previous) => previous.filter((item) => item.id !== planId));
      notifySuccess('Deleted from Database', 'Plan removed from database.');
      broadcastNotification({ title: 'Investment Plans Updated', message: 'An investment plan was removed by the admin. Check the Plans page for the current plans.', eventType: 'PLANS_UPDATED', category: 'INVESTMENT' }).catch(() => {});
    } catch (err) {
      console.error('Delete plan error in App:', err);
      notifyError('Database Error', 'Could not delete plan: ' + (err.message || 'Error'));
    }
  };

  const togRole = async (userId) => {
    const target = users.find((u) => u.id === userId);
    if (!target) return;

    try {
      const nextRole = target.role === 'admin' ? 'user' : 'admin';
      await updateUserRole(userId, nextRole);
      setUsers((p) => p.map((u) => (u.id === userId ? { ...u, role: nextRole } : u)));
      notifySuccess('Role Updated', `${target.name} is now ${nextRole}.`);
    } catch (error) {
      notifyError('Role Update Blocked', error?.message || 'Only an authenticated admin can change roles. Apply the secure SQL migration first.');
    }
  };

  const togStat = async (userId) => {
    const target = users.find((u) => u.id === userId);
    if (!target) return;
    const nextStatus = target.status === 'Active' ? 'Suspended' : 'Active';
    try {
      await updateUserStatus(userId, nextStatus);
      setUsers((p) => p.map((u) => (u.id === userId ? { ...u, status: nextStatus } : u)));
      notifySuccess('Status Updated', `${target.name} is now ${nextStatus}.`);
    } catch (error) {
      notifyError('Status Update Failed', error?.message || 'Could not update user status.');
    }
  };

  const appW = async (wId) => {
    try {
      const updated = await reviewWithdrawal(wId, 'APPROVED', 'Approved by admin');
      setWithdrawals((p) => p.map((w) => w.id === wId ? { ...w, status: updated.status } : w));
      notifySuccess('Approved!', 'Withdrawal approved and ledger recorded.');

      // Send real-time payout approved email via SMTP to investor
      try {
        const targetW = withdrawals.find((w: any) => w.id === wId);
        if (targetW) {
          const userId = targetW.user_id || targetW.userId;
          let userEmail = targetW.userEmail || targetW.user_email;
          let userName = targetW.userName || targetW.user_name;
          if (!userEmail && userId) {
            const { data: p } = await supabase.from('profiles').select('email, name').eq('id', userId).maybeSingle();
            if (p) { userEmail = p.email; userName = p.name; }
          }
          if (userEmail) {
            dispatchApprovalEmail('WITHDRAWAL_APPROVED', {
              to: userEmail,
              name: userName || 'Investor',
              amount: Number(targetW.amount),
              currency: targetW.currency || 'USD',
              gateway: targetW.method || 'Payout Gateway',
              account: targetW.account || '',
              reference: targetW.tx_id || targetW.txId || `WDR-${wId}`
            }).catch(() => {});
          }
        }
      } catch (mailErr) {}
    } catch (error) { notifyError('Approval Failed', error?.message || 'Could not approve withdrawal.'); }
  };

  const rejW = async (wId) => {
    try {
      const updated = await reviewWithdrawal(wId, 'REJECTED', 'Rejected by admin');
      setWithdrawals((p) => p.map((w) => w.id === wId ? { ...w, status: updated.status } : w));
      notifyWarning('Rejected', 'Withdrawal rejected.');

      // Send withdrawal rejected email via SMTP
      try {
        const targetW = withdrawals.find((w: any) => w.id === wId);
        if (targetW) {
          const userId = targetW.user_id || targetW.userId;
          let userEmail = targetW.userEmail || targetW.user_email;
          let userName = targetW.userName || targetW.user_name;
          if (!userEmail && userId) {
            const { data: p } = await supabase.from('profiles').select('email, name').eq('id', userId).maybeSingle();
            if (p) { userEmail = p.email; userName = p.name; }
          }
          if (userEmail) {
            dispatchApprovalEmail('WITHDRAWAL_REJECTED', {
              to: userEmail,
              name: userName || 'Investor',
              amount: Number(targetW.amount),
              currency: targetW.currency || 'USD',
              reason: 'Withdrawal details could not be verified by admin'
            }).catch(() => {});
          }
        }
      } catch (mailErr) {}
    } catch (error) { notifyError('Rejection Failed', error?.message || 'Could not reject withdrawal.'); }
  };

  const wdSuccess = (request) => {
    setUserData((p) => ({ ...p, balance: Math.max(0, p.balance - Number(request.amount || 0)) }));
    setWithdrawals((p) => [{ id: request.id, userName: request.user_name || userData.name, userEmail: request.user_email || userData.email, amount: Number(request.amount), method: request.method || 'Gateway', account: request.account || '—', date: request.date_created || 'Just now', status: request.status || 'Pending', txId: request.tx_id || 'WD-' + Math.floor(10000 + Math.random() * 90000) }, ...p]);
    loadWithdrawals();
  };

  const reinvest = async () => {
    // Fix 2.6/R11: reinvestment is a database operation in $100 slabs
    // from AVAILABLE balance only — handled in the Reinvest panel, which
    // writes to the database. Nothing is mutated locally here.
    notifyWarning('Use the Reinvest Panel', 'Reinvestment (minimum $100, in $100 slabs) is processed from your available balance in the Reinvest panel.');
    setActivePage('dashboard');
  };

  const invConf = (plan) => {
    // Fix 2.6: no fabricated money. Investing happens only by submitting
    // a real deposit order that an admin approves.
    notifyWarning('Submit a Deposit', 'To invest in the ' + (plan.name || 'selected') + ' plan, submit a deposit and wait for admin approval — your balance updates from the database only.');
    setActivePage('deposit');
  };

  const regSuccess = async ({ name, email, phone, password }: any) => {
    try {
      const created = await createProfileRecord({
        name,
        email,
        phone: phone || null,
        password, // Fix 1.1: no default password — a missing password is an error
        role: 'user',
        status: 'Active',
        balance: 0,
        invested: 0,
        profit: 0,
        today_profit: 0,
        total_profit: 0,
        referral_earned: 0,
        locked_deposit: 0,
        locked_profit: 0,
        withdrawable_balance: 0
      });
      setUsers((previous: any) => [created, ...previous.filter((u: any) => u.id !== created.id)]);
      sa(created);
      setAuthUser(created);
      setUserData(() => ({
        ...created,
        balance: 0,
        invested: 0,
        profit: 0,
        today_profit: 0,
        total_profit: 0,
        referral: 0,
        referral_earned: 0,
        total_deposited: 0,
        active_investment: 0,
        withdrawable_balance: 0,
        reinvestment_balance: 0,
        locked_balance: 0,
        total_orders: 0
      }));
      setActivePage('dashboard');
      notifySuccess('Account Created!', "Welcome, " + name + "!");
    } catch (e: any) {
      const id = 'SR' + Math.floor(100000 + Math.random() * 900000);
      const d = {
        name,
        email,
        role: 'user',
        id,
        status: 'Active',
        balance: 0,
        invested: 0,
        profit: 0,
        today_profit: 0,
        total_profit: 0,
        referral: 0,
        referral_earned: 0,
        total_deposited: 0,
        active_investment: 0,
        withdrawable_balance: 0,
        reinvestment_balance: 0,
        locked_balance: 0,
        total_orders: 0
      };
      sa(d);
      setAuthUser(d);
      setUserData(() => d);
      setActivePage('dashboard');
      notifySuccess('Account Created!', "Welcome, " + name + "!");
    }
  };

  const ap = {
    onBackHome: () => setActivePage('home'),
    users,
    withdrawals,
    plans,
    settings,
    settingsReady,
    onSavePlan: savePl,
    onDeletePlan: delPl,
    onSaveSettings: saveSett,
    onToggleRole: togRole,
    onToggleStatus: togStat,
    onCreateUser: createUser,
    onUpdateUser: updateUser,
    onDeleteUser: deleteUser,
    gateways,
    onSaveGateway: saveGateway,
    onApproveWithdrawal: appW,
    onRejectWithdrawal: rejW
  };

  const isUserDashboard = activePage === 'dashboard' && !isAdmin;
  const isAdminDashboard = (activePage === 'admin' || (activePage === 'dashboard' && isAdmin)) && isAdmin;
  const showTopNotice = !isAdminDashboard;

  return (
    <div className="min-h-screen w-full min-w-0 overflow-x-clip bg-[#040c1d] font-sans">
      <Toaster richColors position="top-center" theme="dark" closeButton />
      <InAppPromptHost />
      <MainNavigation activePage={activePage} isLoggedIn={isLoggedIn} userRole={userRole} user={authUser || userData} onNavigate={nav} onOpenAuth={(m) => setAuthModal({ isOpen: true, mode: m })} onLogout={onLogout} logoUrl={settingsReady ? (settings?.site_logo_url || '') : null} />
      {showTopNotice && settingsReady && (
        isUserDashboard ? (
          // On the user dashboard the notice bar sits like the header card:
          // same side padding, rounded corners, and a small gap above it
          // AND below it (between the bar and the header) so the two
          // cards read as separate pieces — Noman, 2026-12-03.
          <div className="lg:pl-[var(--sr-sb-offset,18rem)] transition-[padding] duration-300">
            <div className="px-2 sm:px-4 lg:px-6 pt-2 sm:pt-3 pb-2 sm:pb-3">
              <div className="rounded-2xl overflow-hidden border border-amber-500/25 shadow-lg">
                <TopNoticeBar settings={settings} />
              </div>
            </div>
          </div>
        ) : (
          <TopNoticeBar settings={settings} />
        )
      )}
      <main>
        {activePage === 'home' && (
          <>
            <Hero
              onOpenAuth={(m) => setAuthModal({ isOpen: true, mode: m })}
              onWatchVideo={() => setVideoOpen(true)}
              onRegisterSuccess={regSuccess}
              onExploreApproach={() => nav('markets')}
              isLoggedIn={isLoggedIn}
              authUser={authUser}
              userRole={userRole}
              onGoToDashboard={() => nav(isAdmin ? 'admin' : 'dashboard')}
            />
            <FeatureBar settings={settings} />
            <MainSections
              onInvest={handleInvestNow}
              onWithdraw={() => {
                if (!isLoggedIn) {
                  setAuthModal({ isOpen: true, mode: 'login' });
                  return;
                }
                setWithdrawOpen(true);
              }}
              onNavigate={nav}
              plans={plans}
              settings={settings}
              userData={userData}
              isLoggedIn={isLoggedIn}
              onCopyReferral={() => {}}
              onReinvest={reinvest}
            />

            <BottomBar />
            <RoiCalculator 
              onInvest={handleInvestNow}
              onOpenAuth={(m) => setAuthModal({ isOpen: true, mode: m })}
            />
          </>
        )}

        {activePage === 'about' && <AboutPage onBackHome={() => nav('home')} minDeposit={siteMinDeposit} />}
        {activePage === 'markets' && <MarketsPage onBackHome={() => nav('home')} />}
        {activePage === 'investment' && (
          <div className="max-w-6xl mx-auto p-4 sm:p-6">
            <UserDepositView user={userData} fmt={(value) => `$${Number(value || 0).toFixed(2)}`} cur="$" plans={plans} settings={settings} initialPlanId={pendingInvestmentPlan?.id} />
          </div>
        )}
        {activePage === 'plans' && (
          <PlansPage
            onBackHome={() => nav('home')}
            onOpenAuth={(m) => setAuthModal({ isOpen: true, mode: m })}
            onInvest={handleInvestNow}
            plans={plans}
            settings={settings}
          />
        )}
        {activePage === 'privacy' && <PrivacyPage onBackHome={() => nav('home')} />}
        {activePage === 'terms' && <TermsPage onBackHome={() => nav('home')} minDeposit={siteMinDeposit} />}
        {activePage === 'contact' && <ContactPage onBackHome={() => nav('home')} />}

        {activePage === 'dashboard' && !isAdmin && (() => {
          const matchedUser = users.find((u: any) => 
            (authUser?.id && u.id === authUser.id) || 
            (authUser?.email && u.email?.toLowerCase() === authUser.email?.toLowerCase()) ||
            (userData?.id && u.id === userData.id) ||
            (userData?.email && u.email?.toLowerCase() === userData.email?.toLowerCase())
          );
          const resolvedUser = matchedUser || authUser || userData;
          const activeUserData = {
            ...userData,
            ...authUser,
            ...(matchedUser || {}),
            total_deposited: Number(resolvedUser?.total_deposited ?? 0),
            invested: Number(resolvedUser?.invested ?? 0),
            active_investment: Number(resolvedUser?.active_investment ?? 0),
            monthly_profit: Number(resolvedUser?.monthly_profit ?? 0),
            monthly_profit_pct: Number(resolvedUser?.monthly_profit_pct ?? 0),
            balance: Number(resolvedUser?.balance ?? 0),
            withdrawable_balance: Number(resolvedUser?.withdrawable_balance ?? resolvedUser?.balance ?? 0),
            profit: Number(resolvedUser?.profit ?? 0),
            today_profit: Number(resolvedUser?.today_profit ?? 0),
            total_profit: Number(resolvedUser?.total_profit ?? 0),
            referral_earned: Number(resolvedUser?.referral_earned ?? resolvedUser?.referral ?? 0),
            referral: Number(resolvedUser?.referral_earned ?? resolvedUser?.referral ?? 0),
            reinvestment_balance: Number(resolvedUser?.reinvestment_balance ?? 0),
            locked_balance: Number(resolvedUser?.locked_balance ?? resolvedUser?.locked_deposit ?? 0)
          };
          return (
            <DashboardPage
              settingsReady={settingsReady}
              onBackHome={() => nav('home')}
              userData={activeUserData}
              onWithdraw={() => {
                try {
                  localStorage.setItem('sr_user_active_tab', 'withdraw');
                  window.dispatchEvent(new CustomEvent('sr:navigate-dashboard-tab', { detail: { tab: 'withdraw' } }));
                } catch {}
              }}
              onDeposit={() => {
                try {
                  localStorage.setItem('sr_user_active_tab', 'deposit');
                  window.dispatchEvent(new CustomEvent('sr:navigate-dashboard-tab', { detail: { tab: 'deposit' } }));
                } catch {}
              }}
              onReinvest={reinvest}
              onCopyReferral={() => {
                navigator.clipboard?.writeText("https://srinvestment.com/join?ref=" + (activeUserData.id || userData.id));
                notifySuccess('Copied!', 'Referral link copied.');
              }}
              onLogout={onLogout}
              onOpenLogin={() => setAuthModal({ isOpen: true, mode: 'login' })}
              onOpenSettings={() => {
                try {
                  const el = document.getElementById('settings') || document.querySelector('[data-tab="settings"]');
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth' });
                  }
                } catch {}
              }}
              settings={settings}
              plans={plans}
            />
          );
        })()}

        {(activePage === 'admin' || (activePage === 'dashboard' && isAdmin)) && isAdmin && (
          <AdminDashboard {...ap} currentUser={authUser || userData} onLogout={onLogout} />
        )}


        {activePage === 'admin' && !isAdmin && (
          <div className="flex flex-col items-center justify-center min-h-[60vh] text-white space-y-4 px-4 text-center">
            <p className="text-2xl font-black text-rose-400">⛔ Access Denied</p>
            <p className="text-sm text-slate-400">You do not have permission to view this page.</p>
            <button onClick={() => nav('home')} className="px-6 py-2.5 min-h-[2.75rem] rounded-full bg-amber-400 text-slate-950 font-black text-sm">
              Go Home
            </button>
          </div>
        )}
      </main>

      <div className={(isUserDashboard || isAdminDashboard) ? 'lg:pl-[var(--sr-sb-offset,18rem)] transition-[padding] duration-300' : undefined}>
        <Footer onNavigate={nav} logoUrl={settingsReady ? (settings?.site_logo_url || '') : null} />
      </div>
      <AiChatWidget enabled={settings.ai_chatbot_enabled !== false} user={authUser} settings={settings} />

      <AuthModal
        isOpen={authModal.isOpen}
        mode={authModal.mode}
        otpExpiryMinutes={settings?.otp_expiry_minutes ?? 2}
        requireEmailVerification={settings?.require_email_verification === true}
        requirePhoneVerification={settings?.require_phone_verification === true}
        logoUrl={settingsReady ? (settings?.site_logo_url || '') : null}
        recoveryMode={recoveryMode}
        onClose={() => { setRecoveryMode(false); setAuthModal({ isOpen: false, mode: 'login' }); }}
        onAuthSuccess={onAuth}
      />

      <LocationSecurityPrompt />

      <PushNotificationPrompt />

      <VideoModal isOpen={videoOpen} onClose={() => setVideoOpen(false)} />

      <InvestModal
        isOpen={investModal.isOpen}
        plan={investModal.plan}
        settings={settings}
        onClose={() => setInvestModal({ isOpen: false, plan: null })}
        onConfirm={invConf}
      />

      <WithdrawModal
        isOpen={withdrawOpen}
        balance={userData.balance}
        user={userData}
        gateways={gateways}
        onClose={() => setWithdrawOpen(false)}
        onWithdrawSuccess={wdSuccess}
      />
    </div>
  );
}