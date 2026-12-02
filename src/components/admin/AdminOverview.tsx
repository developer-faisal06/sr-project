import React, { useEffect, useState } from 'react';
import {
  Users, UserPlus, ShieldCheck, CreditCard, Clock, DollarSign, Lock,
  TrendingUp, Wallet, MessagesSquare, Inbox, RefreshCw, Landmark,
  PiggyBank, ArrowRight
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';

// Admin Dashboard — the admin panel's home page. A live overview of the
// whole site, read straight from the database: what is pending and needs
// the admin's attention, user counts, every money total, and the latest
// activity. Cards with an arrow jump to the panel section that handles
// them.

const money = (n: any) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (n: any) => Number(n || 0).toLocaleString('en-US');
const dhakaToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
const dayOf = (iso: any) => {
  if (!iso) return '';
  try { return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }); } catch { return ''; }
};
const shortDate = (iso: any) => {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' }); } catch { return '—'; }
};
const sum = (rows: any[], key: string, filter?: (r: any) => boolean) =>
  (rows || []).filter((r) => !filter || filter(r)).reduce((acc, r) => acc + (Number(r?.[key]) || 0), 0);

export default function AdminOverview({ users = [], withdrawals = [], onGoTab }: any) {
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<any[]>([]);
  const [activeInv, setActiveInv] = useState<any[]>([]);
  const [kycRows, setKycRows] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [inboxRows, setInboxRows] = useState<any[]>([]);
  const [profitRows, setProfitRows] = useState<any[]>([]);

  const load = async () => {
    setLoading(true);
    const settle = async (q: any, setter: any) => {
      try { const { data } = await q; if (data) setter(data); } catch {}
    };
    await Promise.all([
      settle(supabase.from('investment_orders').select('id, user_id, plan_id, amount, status, created_at, payment_transaction_id').order('created_at', { ascending: false }).limit(200), setOrders),
      settle(supabase.from('active_investments').select('invested_amount, status'), setActiveInv),
      settle(supabase.from('user_kyc_profiles').select('kyc_status'), setKycRows),
      settle(supabase.from('support_tickets').select('status, unread_for_admin'), setTickets),
      settle(supabase.from('contact_messages').select('is_read'), setInboxRows),
      settle(supabase.from('daily_profit_logs').select('daily_profit_amount, profit_date').order('profit_date', { ascending: false }).limit(2000), setProfitRows)
    ]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const today = dhakaToday();

  // ---- Users (from the profiles already loaded by the panel) ----
  const totalUsers = users.length;
  const activeUsers = users.filter((u: any) => u.status === 'Active').length;
  const inactiveUsers = totalUsers - activeUsers;
  const newToday = users.filter((u: any) => dayOf(u.created_at) === today).length;
  const totalReferrals = sum(users, 'total_referrals');
  const kycApproved = users.filter((u: any) => u.kyc_status === 'APPROVED').length;

  // ---- Money held in user accounts ----
  const usersBalance = sum(users, 'balance');
  const usersWithdrawable = sum(users, 'withdrawable_balance');
  const lockedDeposits = sum(users, 'locked_deposit');
  const lockedProfit = sum(users, 'locked_profit');
  const lockedCommission = sum(users, 'locked_referral_commission');
  const availableCommission = sum(users, 'available_commission');
  const totalDepositedAllTime = sum(users, 'total_deposited');
  const totalProfitAllTime = sum(users, 'total_profit');

  // ---- Deposits / orders ----
  const pendingOrders = orders.filter((o) => o.status === 'Pending');
  const approvedOrders = orders.filter((o) => o.status === 'Approved');
  const pendingDepositAmount = sum(pendingOrders, 'amount');
  const approvedDepositAmount = sum(approvedOrders, 'amount');

  // ---- Withdrawals (panel prop) ----
  const pendingWd = (withdrawals || []).filter((w: any) => w.status === 'Pending');
  const pendingWdAmount = sum(pendingWd, 'amount');
  const approvedWdAmount = sum(withdrawals, 'amount', (w: any) => w.status === 'Approved');

  // ---- Investments & profit engine ----
  const activeCapital = sum(activeInv, 'invested_amount', (r) => r.status === 'Active');
  const activeInvCount = activeInv.filter((r) => r.status === 'Active').length;
  const profitToday = sum(profitRows.filter((r) => r.profit_date === today), 'daily_profit_amount');
  const profitTotal = sum(profitRows, 'daily_profit_amount');

  // ---- Pending / attention ----
  const kycPending = kycRows.filter((r) => r.kyc_status === 'SUBMITTED' || r.kyc_status === 'UNDER_REVIEW').length;
  const openTickets = tickets.filter((t) => t.status !== 'CLOSED' && t.status !== 'RESOLVED').length;
  const unreadTickets = tickets.filter((t) => t.unread_for_admin === true || t.unread_for_admin === 1).length;
  const unreadInbox = inboxRows.filter((m) => !m.is_read || Number(m.is_read) === 0).length;

  const userNameById = (id: any) => (users.find((u: any) => u.id === id)?.name) || 'User';
  const recentUsers = [...users].sort((a: any, b: any) => String(b.created_at || '').localeCompare(String(a.created_at || ''))).slice(0, 5);
  const recentOrders = orders.slice(0, 6);

  const attention = [
    { label: 'Pending Deposits', value: num(pendingOrders.length), sub: money(pendingDepositAmount) + ' waiting', Icon: CreditCard, tab: 'deposits', hot: pendingOrders.length > 0 },
    { label: 'Pending Withdrawals', value: num(pendingWd.length), sub: money(pendingWdAmount) + ' waiting', Icon: Clock, tab: 'withdrawals', hot: pendingWd.length > 0 },
    { label: 'KYC to Review', value: num(kycPending), sub: 'submitted & under review', Icon: ShieldCheck, tab: 'kyc-review', hot: kycPending > 0 },
    { label: 'Open Support Tickets', value: num(openTickets), sub: num(unreadTickets) + ' unread by admin', Icon: MessagesSquare, tab: 'support-tickets', hot: openTickets > 0 },
    { label: 'Unread Inbox', value: num(unreadInbox), sub: 'contact messages', Icon: Inbox, tab: 'inbox', hot: unreadInbox > 0 }
  ];

  const moneyCards = [
    { label: 'Total Deposited (all time)', value: money(totalDepositedAllTime), Icon: Landmark, color: 'text-emerald-400', tab: 'deposits' },
    { label: 'Approved Deposits', value: money(approvedDepositAmount), Icon: DollarSign, color: 'text-emerald-400', tab: 'deposits' },
    { label: 'Active Investment Capital', value: money(activeCapital), sub: num(activeInvCount) + ' running investments', Icon: TrendingUp, color: 'text-cyan-400', tab: 'locks' },
    { label: "Users' Available Balance", value: money(usersBalance), Icon: Wallet, color: 'text-sky-400', tab: 'users' },
    { label: 'Withdrawable Balance', value: money(usersWithdrawable), Icon: PiggyBank, color: 'text-sky-400', tab: 'users' },
    { label: 'Locked Deposits', value: money(lockedDeposits), Icon: Lock, color: 'text-amber-400', tab: 'locks' },
    { label: 'Locked Profit', value: money(lockedProfit), Icon: Lock, color: 'text-amber-400', tab: 'locks' },
    { label: 'Locked Referral Commission', value: money(lockedCommission), Icon: Lock, color: 'text-amber-400', tab: 'locks' },
    { label: 'Available Commission', value: money(availableCommission), Icon: DollarSign, color: 'text-teal-400', tab: 'referral' },
    { label: 'Total Profit Credited', value: money(totalProfitAllTime || profitTotal), sub: money(profitToday) + ' credited today', Icon: TrendingUp, color: 'text-violet-400', tab: 'profit-logs' },
    { label: 'Approved Payouts', value: money(approvedWdAmount), Icon: DollarSign, color: 'text-teal-400', tab: 'withdrawals' },
    { label: 'Pending Payouts', value: money(pendingWdAmount), sub: num(pendingWd.length) + ' requests waiting', Icon: Clock, color: 'text-amber-400', tab: 'withdrawals' }
  ];

  const userCards = [
    { label: 'Total Users', value: num(totalUsers), Icon: Users, color: 'text-blue-400', tab: 'users' },
    { label: 'Active Users', value: num(activeUsers), sub: num(inactiveUsers) + ' not active', Icon: Users, color: 'text-emerald-400', tab: 'users' },
    { label: 'New Users Today', value: num(newToday), Icon: UserPlus, color: 'text-cyan-400', tab: 'users' },
    { label: 'KYC Approved Users', value: num(kycApproved), sub: num(kycPending) + ' waiting for review', Icon: ShieldCheck, color: 'text-teal-400', tab: 'kyc-review' },
    { label: 'Total Referrals', value: num(totalReferrals), Icon: Users, color: 'text-violet-400', tab: 'referral' }
  ];

  const Card = ({ label, value, sub, Icon, color = 'text-cyan-400', tab, hot }: any) => (
    <button
      type="button"
      disabled={!tab}
      onClick={() => tab && onGoTab && onGoTab(tab)}
      className={`bg-[#071738] border rounded-2xl p-4 shadow-xl text-left w-full ${hot ? 'border-amber-500/50' : 'border-[#173b7d]'} ${tab ? 'hover:border-cyan-400/50 cursor-pointer' : 'cursor-default'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-400 leading-tight">{label}</span>
        <span className="flex items-center gap-1 shrink-0">
          <Icon className={`w-4 h-4 ${hot ? 'text-amber-400' : color}`} />
          {tab && <ArrowRight className="w-3 h-3 text-slate-500" />}
        </span>
      </div>
      <span className={`text-xl sm:text-2xl font-black mt-1 block ${hot ? 'text-amber-300' : 'text-white'}`}>{value}</span>
      {sub && <span className="text-[11px] text-slate-500 block mt-0.5">{sub}</span>}
      {hot && <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full bg-rose-600/30 text-rose-300 text-[10px] font-bold">Action Needed</span>}
    </button>
  );

  const orderBadge = (status: string) =>
    status === 'Approved' ? 'bg-emerald-500/15 text-emerald-300' : status === 'Rejected' ? 'bg-rose-500/15 text-rose-300' : 'bg-amber-500/15 text-amber-300';

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-white">Admin Dashboard</h2>
          <p className="text-xs text-slate-400 mt-0.5">Full site overview — live from your database. Tap any card to open its section.</p>
        </div>
        <button type="button" onClick={load} className="btn-neu-clay flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-slate-900/70 px-3 py-2 text-[11px] font-bold text-cyan-300 hover:text-white shrink-0">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div>
        <p className="px-1 pb-2 text-[10px] font-black uppercase tracking-widest text-amber-400/90">Needs your attention</p>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
          {attention.map((c) => <Card key={c.label} {...c} />)}
        </div>
      </div>

      <div>
        <p className="px-1 pb-2 text-[10px] font-black uppercase tracking-widest text-cyan-400/90">Money overview</p>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {moneyCards.map((c) => <Card key={c.label} {...c} />)}
        </div>
      </div>

      <div>
        <p className="px-1 pb-2 text-[10px] font-black uppercase tracking-widest text-cyan-400/90">Users</p>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
          {userCards.map((c) => <Card key={c.label} {...c} />)}
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-[#071738] border border-[#173b7d] rounded-2xl p-4 sm:p-5 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-black text-white">Latest Deposit Requests</h3>
            <button type="button" onClick={() => onGoTab && onGoTab('deposits')} className="text-[11px] font-bold text-cyan-300 hover:text-white flex items-center gap-1">Open queue <ArrowRight className="w-3 h-3" /></button>
          </div>
          {recentOrders.length === 0 && <p className="text-xs text-slate-500">{loading ? 'Loading…' : 'No deposit requests yet.'}</p>}
          <div className="space-y-2">
            {recentOrders.map((o) => (
              <div key={o.id} onClick={() => onGoTab && onGoTab('deposits')} className="flex items-center justify-between gap-3 rounded-xl bg-[#030c1f] border border-[#1a3c75] px-3 py-2.5 cursor-pointer hover:border-cyan-400/50 transition">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{userNameById(o.user_id)}</p>
                  <p className="text-[10px] text-slate-500">{shortDate(o.created_at)}{o.payment_transaction_id ? ` · TxID ${String(o.payment_transaction_id).slice(0, 14)}` : ''}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-black text-white">{money(o.amount)}</p>
                  <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${orderBadge(o.status)}`}>{o.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#071738] border border-[#173b7d] rounded-2xl p-4 sm:p-5 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-black text-white">Newest Members</h3>
            <button type="button" onClick={() => onGoTab && onGoTab('users')} className="text-[11px] font-bold text-cyan-300 hover:text-white flex items-center gap-1">All users <ArrowRight className="w-3 h-3" /></button>
          </div>
          {recentUsers.length === 0 && <p className="text-xs text-slate-500">{loading ? 'Loading…' : 'No users yet.'}</p>}
          <div className="space-y-2">
            {recentUsers.map((u: any) => (
              <div key={u.id} onClick={() => onGoTab && onGoTab('users')} className="flex items-center justify-between gap-3 rounded-xl bg-[#030c1f] border border-[#1a3c75] px-3 py-2.5 cursor-pointer hover:border-cyan-400/50 transition">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{u.name || 'User'}</p>
                  <p className="text-[10px] text-slate-500 truncate">{u.email || ''}</p>
                </div>
                <div className="text-right shrink-0">
                  <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${u.status === 'Active' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>{u.status || '—'}</span>
                  <p className="text-[10px] text-slate-500 mt-0.5">Joined {shortDate(u.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
