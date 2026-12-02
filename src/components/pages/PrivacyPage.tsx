import React from 'react';
import { ArrowLeft, ShieldCheck, Lock, EyeOff, FileText } from 'lucide-react';

export default function PrivacyPage({ onBackHome }) {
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
        <span className="text-xs font-black text-amber-400 uppercase tracking-wider">LEGAL DOCUMENTATION</span>
        <h1 className="text-3xl sm:text-4xl font-black text-white">Privacy Policy</h1>
        <p className="text-xs text-slate-400">Last updated: November 2026</p>
      </div>

      <div className="bg-[#071738] border border-[#173b7d] rounded-3xl p-6 sm:p-8 space-y-6 text-sm text-slate-300 leading-relaxed">
        <div>
          <h3 className="text-lg font-bold text-white mb-2">1. Information We Collect</h3>
          <p>
            To open and operate your SR Investment account, we collect the information you provide during registration and identity verification — such as your name, email address, phone number and KYC documents — together with records of your deposits, investments, profits and withdrawals. We use this information solely to run your account, process transactions, meet verification requirements and provide support.
          </p>
        </div>

        <div>
          <h3 className="text-lg font-bold text-white mb-2">2. Local Storage &amp; Cookies</h3>
          <p>
            Our website uses local browser storage strictly to remember your active user session and preference settings (such as UI theme and dashboard preferences). No persistent third-party tracking cookies are deployed for commercial advertising.
          </p>
        </div>

        <div>
          <h3 className="text-lg font-bold text-white mb-2">3. Data Security</h3>
          <p>
            All data transmitted between your device and our platform is protected with transport layer security (TLS / HTTPS). Account passwords are stored using industry-standard hashing, and access to member data is restricted to authorised personnel only. We review our security practices regularly to keep your information safe.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-200">
          <strong>Questions?</strong> If you have any questions about this policy or how your data is handled, contact our team through Live Support inside your dashboard or via the Contact page.
        </div>
      </div>
    </div>
  );
}
