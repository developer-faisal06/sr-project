import React, { useState } from 'react';
import { 
  Users, DollarSign, Clock, CheckCircle2, ArrowLeft,
  Home, ChevronRight, User as UserIcon, Shield, LogOut, ExternalLink, Sparkles,
  ChevronDown, Settings, Edit3, X, Save, Lock
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { notifySuccess, notifyError } from '../../lib/notify';
import { updateProfileRecord, processEmailQueue, processPushQueue } from '../../services/api';
import UserManagement from './UserManagement';
import DailyProfitLogs from './DailyProfitLogs';


import WithdrawalApproval from './WithdrawalApproval';
import SystemConfig from './SystemConfig';
import PlanManager from './PlanManager';
import NoticeManager from './NoticeManager';
import PaymentGatewayManager from './PaymentGatewayManager';
import ReferralNetwork from './ReferralNetwork';
import AiSupportControl from './AiSupportControl';
import SupportMessages from './SupportMessages';
import SupportTickets from './SupportTickets';
import SupportCustomization from './SupportCustomization';
import Inbox from './Inbox';
import NotificationCenter from '../NotificationCenter';
import SupportCenterBuilder from './SupportCenterBuilder';
import SupportFaqManager from './SupportFaqManager';
import LockManagement from './LockManagement';
import DepositManagement from './DepositManagement';
import KycManagement from './KycManagement';
import AdminTopNav from './AdminTopNav';
import TabErrorBoundary from './TabErrorBoundary';
import AdminOverview from './AdminOverview';
import AdminNotificationsView from './AdminNotificationsView';
import LoggedInDevicesView from './LoggedInDevicesView';

// The only tab ids this dashboard can render. Anything else stored in
// localStorage or arriving via a navigation event (e.g. 'dashboard',
// written by an old menu bug) must fall back to the panel's main tab —
// otherwise the dashboard strands on "This section is not available"
// and keeps re-saving the bad value, breaking every later visit.
const ADMIN_TAB_IDS = [
  'dashboard', 'notifications', 'devices', 'withdrawals', 'profit-logs', 'locks', 'deposits', 'plans', 'users',
  'kyc-review', 'referral', 'payments', 'notice', 'config',
  'ai-support', 'support-messages', 'support-tickets',
  'support-customization', 'support-builder', 'support-faq', 'inbox'
];
// The panel's home is the Admin Dashboard overview ('dashboard'); any
// unknown tab id lands there instead of on a dead end.
const validAdminTab = (tab: any) => (ADMIN_TAB_IDS.includes(tab) ? tab : 'dashboard');


export default function AdminDashboard({
  onBackHome, 
  users, 
  withdrawals, 
  plans,
  settings,
  settingsReady,
  onSavePlan, 
  onDeletePlan, 
  onSaveSettings, 
  onToggleRole, 
  onToggleStatus, 
  onCreateUser, onUpdateUser, onDeleteUser,
  gateways,
  onSaveGateway,
  onApproveWithdrawal, 
  onRejectWithdrawal,
  currentUser,
  onLogout
}: any) {

  // Refresh-safe: the panel reopens on the tab the admin was actually
  // on (persisted in localStorage), validated against the known ids —
  // a browser refresh must never throw the admin back to the overview.
  // Clicking "Admin Panel" in the sidebar still opens the overview:
  // that click dispatches tab 'dashboard' through sr:navigate-admin-tab
  // like every other menu item.
  const [activeTab, setActiveTab] = useState(() => {
    try { return validAdminTab(localStorage.getItem('sr_admin_active_tab') || 'dashboard'); }
    catch { return 'dashboard'; }
  });

  // Sync the main menu's highlight to the tab restored on mount.
  React.useEffect(() => {
    try {
      window.dispatchEvent(new CustomEvent('sr:navigate-admin-tab', { detail: { tab: activeTab } }));
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    try {
      if (activeTab) localStorage.setItem('sr_admin_active_tab', activeTab);
    } catch {}
  }, [activeTab]);
  const [pendingConversationId, setPendingConversationId] = useState(null);
  React.useEffect(() => {
    const openSupport = (event) => { if (event.detail?.conversationId) { setPendingConversationId(event.detail.conversationId); setActiveTab('support-messages'); } };
    const openInbox = () => setActiveTab('inbox');
    window.addEventListener('sr:auto-open-support', openSupport);
    window.addEventListener('sr:auto-open-inbox', openInbox);
    return () => { window.removeEventListener('sr:auto-open-support', openSupport); window.removeEventListener('sr:auto-open-inbox', openInbox); };
  }, []);

  React.useEffect(() => {
    const navigateFromMain = (event) => { if (event.detail?.tab) setActiveTab(validAdminTab(event.detail.tab)); };
    window.addEventListener('sr:navigate-admin-tab', navigateFromMain);
    return () => window.removeEventListener('sr:navigate-admin-tab', navigateFromMain);
  }, []);

  // Bring the newly selected tab into view. Tab content renders below the
  // always-visible KPI cards and the page used to keep its old scroll
  // position on a tab switch, so a short tab or
  // its loading state could open entirely off-screen and the switch looked
  // like nothing happened.
  React.useEffect(() => {
    try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch {}
  }, [activeTab]);

  // Dispatch any DB-queued event emails (daily profit credits,
  // referral commissions) whenever the admin panel opens.
  React.useEffect(() => {
    processEmailQueue().catch(() => {});
    processPushQueue().catch(() => {});
  }, []);

  const pendingCount = withdrawals.filter((w) => w.status === 'Pending').length;
  const totalCapital = users.reduce((acc, u) => acc + (u.invested || 0), 0);
  const totalApproved = withdrawals
    .filter((w) => w.status === 'Approved')
    .reduce((acc, w) => acc + (w.amount || 0), 0);

  const [userDropdown, setUserDropdown] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [adminProfileForm, setAdminProfileForm] = useState({
    name: currentUser?.name || 'Faisal Ahmed',
    email: currentUser?.email || 'mrfaisal795@gmail.com',
    phone: currentUser?.phone || '',
    password: ''
  });

  const handleUpdateAdminProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      const payload: any = {
        id: currentUser?.id || 'admin',
        name: adminProfileForm.name,
        email: adminProfileForm.email,
        phone: adminProfileForm.phone,
        role: 'admin'
      };
      if (adminProfileForm.password && adminProfileForm.password.trim().length >= 6) {
        payload.password = adminProfileForm.password.trim();
      }
      await updateProfileRecord(payload);
      if (onUpdateUser) {
        onUpdateUser(payload);
      }
      notifySuccess('Profile Updated!', 'Admin profile details saved to database.');
      setShowProfileModal(false);
    } catch (err: any) {
      notifyError('Update Failed', err?.message || 'Could not update admin profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const tabLabels: Record<string, string> = {

    'dashboard': 'Admin Dashboard',
    'notifications': 'Notifications',
    'devices': 'Logged In Devices',
    'withdrawals': 'Withdrawals Queue',
    'profit-logs': 'Daily Profit Logs',
    'locks': 'Lock Management',
    'deposits': 'Deposit Review Queue',
    'plans': 'Plan Management',
    'users': 'User Management',
    'kyc-review': 'KYC Review',
    'referral': 'Referral Network',
    'payments': 'Payment Gateway',
    'notice': 'Notice',
    'config': 'System Config',
    'ai-support': 'Live Support Control',
    'support-messages': 'Support Messages',
    'support-tickets': 'Support Tickets',
    'support-customization': 'Support Customization',
    'support-builder': 'Support Center Builder',
    'support-faq': 'Support FAQ',
    'inbox': 'Inbox'
  };

  const currentTabName = tabLabels[activeTab] || 'Overview';
  const adminName = currentUser?.name || 'Faisal Ahmed';
  const adminEmail = currentUser?.email || 'mrfaisal795@gmail.com';
  const initials = adminName.split(/\s+/).map((n: string) => n.replace(/[^A-Za-z]/g, '')).filter(Boolean).map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() || 'FA';

  return (
    <div className="min-h-[85vh] lg:pl-[max(var(--sr-sb-offset,18rem),2rem)] transition-[padding] duration-300 max-w-[1600px] mx-auto w-full overflow-x-clip px-3 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-0 space-y-6">
      
      {/* Top Navbar with Home Icon, Breadcrumb, Notification Center, and User Dropdown */}
      <AdminTopNav 
        onBackHome={onBackHome}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={currentUser}
        onLogout={onLogout}
        onUpdateUser={onUpdateUser}
        logoUrl={settingsReady === false ? null : (settings?.site_logo_url || '')}
      />

      {/* 4 KPI Metrics — only on the Admin Panel dashboard tab, and every
          card is a shortcut to the section that manages it. */}
      {activeTab === 'dashboard' && (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">

        <button type="button" onClick={() => setActiveTab('users')} className="bg-[#071738] border border-[#173b7d] rounded-2xl p-4 shadow-xl text-left w-full cursor-pointer hover:border-cyan-400/50 transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400">Total Traders</span>
            <Users className="w-4 h-4 text-blue-400" />
          </div>
          <span className="text-2xl font-black text-white mt-1 block">{users.length}</span>
        </button>
        <button type="button" onClick={() => setActiveTab('deposits')} className="bg-[#071738] border border-[#173b7d] rounded-2xl p-4 shadow-xl text-left w-full cursor-pointer hover:border-cyan-400/50 transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400">Total Capital</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <span className="text-2xl font-black text-emerald-400 mt-1 block">${totalCapital}</span>
        </button>
        <button type="button" onClick={() => setActiveTab('withdrawals')} className="bg-[#071738] border border-[#173b7d] rounded-2xl p-4 shadow-xl text-left w-full cursor-pointer hover:border-cyan-400/50 transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400">Pending Payouts</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="flex items-center space-x-2 mt-1">
            <span className="text-2xl font-black text-amber-400">{pendingCount}</span>
            {pendingCount > 0 && <span className="px-2 py-0.5 rounded-full bg-rose-600/30 text-rose-300 text-[10px] font-bold">Action Needed</span>}
          </div>
        </button>
        <button type="button" onClick={() => setActiveTab('withdrawals')} className="bg-[#071738] border border-[#173b7d] rounded-2xl p-4 shadow-xl text-left w-full cursor-pointer hover:border-cyan-400/50 transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400">Total Approved</span>
            <CheckCircle2 className="w-4 h-4 text-cyan-400" />
          </div>
          <span className="text-2xl font-black text-cyan-400 mt-1 block">${totalApproved}</span>
        </button>
      </div>
      )}

      {/* Main content is navigated by MainNavigation. */}
      <div className="min-w-0 space-y-6">
        <TabErrorBoundary key={activeTab} tabName={currentTabName}>

          {activeTab === 'dashboard' && (
            <AdminOverview users={users} withdrawals={withdrawals} onGoTab={setActiveTab} />
          )}

          {activeTab === 'notifications' && (
            <AdminNotificationsView onNavigate={(type: string) => {
              if (type === 'DEPOSIT') setActiveTab('deposits');
              else if (type === 'WITHDRAWAL') setActiveTab('withdrawals');
              else if (type === 'KYC') setActiveTab('kyc-review');
              else if (type === 'TICKET') setActiveTab('support-tickets');
              else if (type === 'SUPPORT') setActiveTab('support-messages');
              else if (type === 'ACCOUNT') setActiveTab('users');
              else if (type === 'INBOX') setActiveTab('inbox');
            }} />
          )}

          {activeTab === 'devices' && (
            <LoggedInDevicesView />
          )}

          {activeTab === 'withdrawals' && (
            <WithdrawalApproval withdrawals={withdrawals} onApprove={onApproveWithdrawal} onReject={onRejectWithdrawal} />
          )}

          {activeTab === 'profit-logs' && <DailyProfitLogs settings={settings} />}

          {activeTab === 'locks' && <LockManagement users={users} settings={settings} onSaveSettings={onSaveSettings} />}
          {activeTab === 'deposits' && <DepositManagement settings={settings} />}

          {activeTab === 'plans' && (
            <PlanManager plans={plans} onSavePlan={onSavePlan} onDeletePlan={onDeletePlan} />
          )}

          {activeTab === 'users' && (
            <UserManagement users={users} onToggleRole={onToggleRole} onToggleStatus={onToggleStatus} onCreateUser={onCreateUser} onUpdateUser={onUpdateUser} onDeleteUser={onDeleteUser} />
          )}

          {activeTab === 'kyc-review' && <KycManagement />}

          {activeTab === 'referral' && (
            <ReferralNetwork settings={settings} users={users} onSaveSettings={onSaveSettings} />
          )}

          {activeTab === 'payments' && (
            <PaymentGatewayManager gateways={gateways} onSaveGateway={onSaveGateway} />
          )}


          {activeTab === 'notice' && (
            <NoticeManager settings={settings} onSaveSettings={onSaveSettings} />
          )}

          {activeTab === 'config' && (
            <SystemConfig settings={settings} onSaveSettings={onSaveSettings} />
          )}

          {activeTab === 'ai-support' && <AiSupportControl settings={settings} onSaveSettings={onSaveSettings} />}
          {activeTab === 'support-messages' && <SupportMessages initialConversationId={pendingConversationId} onConversationOpened={() => setPendingConversationId(null)} />}
          {activeTab === 'support-tickets' && <SupportTickets />}
          {activeTab === 'support-customization' && <SupportCustomization settings={settings} onSaveSettings={onSaveSettings} />}
          {activeTab === 'support-builder' && <SupportCenterBuilder settings={settings} onSaveSettings={onSaveSettings} />}
          {activeTab === 'support-faq' && <SupportFaqManager />}
          {activeTab === 'inbox' && <Inbox />}

          {!tabLabels[activeTab] && (
            <div className="bg-[#071738] border border-[#173b7d] rounded-2xl p-6 text-slate-300 text-sm">
              This section is not available. Use the menu to pick another section.
            </div>
          )}
        </TabErrorBoundary>
        </div>


    </div>
  );
}






