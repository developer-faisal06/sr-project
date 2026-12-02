import React from 'react';
import { ArrowLeft, AlertTriangle, ShieldCheck } from 'lucide-react';

export default function TermsPage({ onBackHome, minDeposit = 200 }: any) {
  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-8">
      <div>
        <button 
          onClick={onBackHome}
          className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-full bg-[#071738] border border-amber-400/40 text-amber-300 hover:text-white text-xs font-bold transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to home</span>
        </button>
      </div>

      <div className="text-center space-y-2">
        <span className="text-xs font-black text-amber-400 uppercase tracking-wider">COMPLIANCE &amp; DISCLOSURE</span>
        <h1 className="text-3xl sm:text-4xl font-black text-white">Terms &amp; Conditions</h1>
        <p className="text-xs text-slate-400">Trading Risk Disclosure &amp; Service Agreement</p>
      </div>

      <div className="bg-[#071738] border border-[#173b7d] rounded-3xl p-6 sm:p-8 space-y-6 text-sm text-slate-300 leading-relaxed">
        
        {/* Risk Banner */}
        <div className="p-4 rounded-2xl bg-rose-500/10 border-2 border-rose-500/40 flex items-start space-x-3 text-rose-200">
          <AlertTriangle className="w-5 h-5 flex-shrink-0 text-rose-400 mt-0.5" />
          <div>
            <strong className="block font-bold text-white mb-1">General Risk Warning</strong>
            <span>
              Trading financial markets, including Gold (XAUUSD) and Silver (XAGUSD), involves significant financial risk. Losses can occur, including loss of principal. No return is guaranteed, and past performance does not indicate future results.
            </span>
          </div>
        </div>

        <div>
          <h3 className="text-lg font-bold text-white mb-2">1. Nature of the Service</h3>
          <p>
            SR Investment provides an online platform for investing in gold and silver (XAUUSD / XAGUSD) market programmes. Deposits are made in USDT (TRC-20) with a minimum of ${minDeposit}. Approved deposits are locked for 30 working days, and daily profit is credited on working days only — weekends (Friday and Saturday) and public holidays are excluded.
          </p>
        </div>

        <div>
          <h3 className="text-lg font-bold text-white mb-2">2. No Financial Advice</h3>
          <p>
            Market information, rates and figures displayed on this platform are provided for general information only and do not constitute financial advice, investment recommendations, or an offer of securities. You are responsible for your own investment decisions.
          </p>
        </div>

        <div>
          <h3 className="text-lg font-bold text-white mb-2">3. Account Verification (KYC)</h3>
          <p>
            To use the deposit and withdrawal features, members must complete identity verification (KYC). We may request supporting documents at any time, and accounts that provide false, incomplete or misleading information may be suspended.
          </p>
        </div>

      </div>
    </div>
  );
}
