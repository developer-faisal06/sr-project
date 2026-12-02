import React, { useState } from 'react';
import { X, CheckCircle, ArrowRight, QrCode, Copy, Check, CreditCard } from 'lucide-react';
import { notifySuccess, notifyWarning, notifyError } from '../lib/notify';
import { submitWithdrawal } from '../services/api';

export function InvestModal({ isOpen, plan, onClose, onConfirm, settings }) {
  const [copied, setCopied] = useState(false);
  if (!isOpen || !plan) return null;

  const binanceAddr = settings?.binance_address || ''; // Fix 2.6: never invent an address — empty means not configured
  const qrUrl = settings?.qr_code_url || '';

  const handleCopy = () => {
    navigator.clipboard?.writeText(binanceAddr);
    setCopied(true);
    notifySuccess('Copied!', 'Binance USDT (TRC20) address copied.');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <div className="sr-modal-shell relative w-full max-w-md bg-[#071738] border-2 border-amber-400/50 rounded-3xl p-4 sm:p-6 text-white shadow-2xl space-y-4">
        <button onClick={onClose} className="sr-touch-target absolute top-3 right-3 sm:top-5 sm:right-5 p-2 rounded-lg text-slate-400 hover:text-white flex items-center justify-center">
          <X className="w-5 h-5" />
        </button>
        <div className="text-center">
          <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">Deposit &amp; Invest</span>
          <h3 className="text-2xl font-black text-white mt-0.5">{plan.name}</h3>
        </div>

        <div className="bg-[#030a1a] p-3 rounded-2xl border border-[#173b7d] space-y-2">
          <div className="flex justify-between text-xs">
            <span className="text-slate-400">Required Amount:</span>
            <span className="font-extrabold text-amber-400 text-sm">{plan.amount}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-slate-400">Monthly Projected ROI:</span>
            <span className="font-extrabold text-emerald-400 text-sm">{plan.roi}</span>
          </div>
        </div>

        {/* Deposit QR & Wallet */}
        <div className="bg-[#030a1a] p-4 rounded-2xl border border-amber-400/30 text-center space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-amber-300 flex items-center space-x-1">
              <QrCode className="w-3.5 h-3.5" />
              <span>Scan QR Code to Pay</span>
            </span>
            {/* Binance Network Badge Highlight */}
            <div className="flex items-center gap-1">
              <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black tracking-wider animate-pulse shadow-sm">
                Network:
              </span>
              <span className="text-[11px] font-black text-amber-300">TRON (TRC20)</span>
            </div>
          </div>

          <div className="inline-block p-2.5 bg-white rounded-xl shadow-md border-2 border-amber-400/40">
            <img src={qrUrl} alt="Deposit QR" className="w-32 h-32 object-contain mx-auto" />
          </div>

          <div>
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono mb-1">
              <span>Binance Pay / USDT Address:</span>
              <span className="text-amber-400 text-[9px] font-bold">Click box to copy</span>
            </div>

            {/* Click anywhere to copy */}
            <div
              role="button"
              tabIndex={0}
              onClick={handleCopy}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleCopy(); } }}
              title="Click anywhere to copy address"
              className={`w-full group cursor-pointer p-2.5 rounded-xl border transition flex items-center justify-between gap-2 text-left ${
                copied
                  ? 'bg-emerald-950/40 border-emerald-400 ring-2 ring-emerald-400/40'
                  : 'bg-[#071738] border-[#173b7d] hover:border-amber-400 hover:bg-[#092252]'
              }`}
            >
              <span className="font-mono text-amber-200 text-xs break-all flex-1 select-all group-hover:text-amber-300 transition">
                {binanceAddr}
              </span>
              <div className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-400/10 border border-amber-400/30 group-hover:bg-amber-400 group-hover:text-slate-950 transition text-amber-300 font-bold">
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400 group-hover:text-slate-950" />
                    <span className="text-[10px] text-emerald-400 group-hover:text-slate-950">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span className="text-[10px]">Copy</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        <button 
          onClick={() => { onConfirm(plan); onClose(); }}
          className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-slate-950 font-black text-xs uppercase shadow-lg flex items-center justify-center space-x-2"
        >
          <span>Confirm &amp; Activate Plan &rarr;</span>
        </button>
      </div>
    </div>
  );
}

export function WithdrawModal({ isOpen, balance, user, gateways = [], onClose, onWithdrawSuccess }) {
  const [method, setMethod] = useState('binance_pay');
  const [account, setAccount] = useState('');
  const [amount, setAmount] = useState(balance || 0);
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const withdrawalGateways = gateways
    .filter((gateway) => gateway.enabled && gateway.withdrawal_enabled)
    ;
  const selectedGateway = withdrawalGateways.find((gateway) => gateway.code === method) || withdrawalGateways[0];

  const handleWithdraw = async (e) => {
    e.preventDefault();
    if (amount > balance) {
      notifyWarning('Insufficient Balance', `Your current balance is $${balance}. You cannot withdraw more than available.`);
      return;
    }
    if (!account) {
      notifyWarning('Account Missing', 'Please enter your receiving account number / wallet address.');
      return;
    }
    if (!selectedGateway) {
      notifyWarning('Gateway Unavailable', 'No withdrawal gateway is enabled for this account.');
      return;
    }
    setSaving(true);
    try {
      const request = await submitWithdrawal({ userId: user?.id, amount: Number(amount), gatewayCode: selectedGateway.code, account: account.trim() });
      notifySuccess('Request Submitted!', `Your payout request for $${request.amount} via ${request.method} is queued for approval.`);
      onWithdrawSuccess(request);
      onClose();
    } catch (error) {
      notifyError('Withdrawal Failed', error?.message || 'Could not submit withdrawal request.');
    } finally { setSaving(false); }
  };


  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <div className="sr-modal-shell relative w-full max-w-md bg-[#071738] border-2 border-amber-400/50 rounded-3xl p-4 sm:p-6 text-white shadow-2xl space-y-5">
        <button onClick={onClose} className="sr-touch-target absolute top-3 right-3 sm:top-5 sm:right-5 p-2 rounded-lg text-slate-400 hover:text-white flex items-center justify-center">
          <X className="w-5 h-5" />
        </button>
        <div className="text-center">
          <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">Fast Payout</span>
          <h3 className="text-2xl font-black text-white mt-1">Withdraw Funds</h3>
          <p className="text-xs text-slate-400 mt-1">Available: ${balance}</p>
        </div>
        <form onSubmit={handleWithdraw} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">Payment Method</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-bold">
              {withdrawalGateways.length > 0 ? withdrawalGateways.map((gateway) => (
                <button 
                  key={gateway.code} type="button" onClick={() => setMethod(gateway.code)}
                  className={`py-2.5 min-h-[40px] px-1 break-words rounded-xl uppercase border ${method === gateway.code ? 'bg-amber-400 text-slate-950 border-amber-400' : 'bg-[#030a1a] border-[#173b7d] text-slate-300'}`}
                >
                  {gateway.name || gateway.code}
                </button>
              )) : <p className="col-span-2 sm:col-span-3 text-slate-400">No withdrawal gateway enabled.</p>}
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">Account Number / Wallet Address</label>
            <input 
              type="text" required placeholder="Enter Binance Pay ID, Wallet Address or Touch 'n Go Number" 
              value={(account ?? '')} onChange={(e) => setAccount(e.target.value)}
              className="w-full px-4 py-2.5 min-h-[44px] rounded-xl bg-[#030a1a] border border-[#173b7d] text-base sm:text-sm text-white focus:outline-none focus:border-amber-400"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">Amount (USD)</label>
            <input 
              type="number" max={balance} min="20" required
              value={(amount ?? '')} onChange={(e) => setAmount(e.target.value)}
              className="w-full px-4 py-2.5 min-h-[44px] rounded-xl bg-[#030a1a] border border-[#173b7d] text-base sm:text-sm text-white focus:outline-none focus:border-amber-400"
            />
          </div>
          <button 
            type="submit"
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 text-white font-black text-sm shadow-lg flex items-center justify-center space-x-2"
          >
            <span>Confirm Withdrawal &rarr;</span>
          </button>
        </form>
      </div>
    </div>
  );
}
