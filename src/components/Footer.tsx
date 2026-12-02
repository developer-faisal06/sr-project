import React from 'react';
import { ShieldCheck, Activity, ChevronRight, MessageSquare, FileText, Clock } from 'lucide-react';

export default function Footer({ onNavigate, logoUrl }: any) {
  const linkCls = "group flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-amber-400 transition-colors cursor-pointer text-left";
  const chevron = <ChevronRight className="w-3.5 h-3.5 text-amber-400/70 group-hover:translate-x-0.5 transition-transform" />;

  return (
    <footer className="bg-[#020713] border-t border-amber-400/20 pt-12 pb-28 sm:pb-8 mt-auto text-white">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">

        {/* Main columns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 pb-10 border-b border-slate-800">

          {/* Brand */}
          <div className="space-y-3">
            {logoUrl && <img src={logoUrl} alt="SR Investment" className="h-11 w-auto max-w-[170px] object-contain mb-1" />}
            <h3 className="text-xl sm:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-amber-400 to-yellow-500">
              SR INVESTMENT
            </h3>
            <p className="text-xs leading-relaxed text-slate-300 max-w-xs">
              A gold &amp; commodity investment platform giving members structured access to the Gold (XAUUSD) and Silver (XAGUSD) markets — with daily profit credited on working days and every balance tracked in real time from a personal dashboard.
            </p>
            <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-slate-900 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold shadow-inner">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <Activity className="w-3.5 h-3.5" />
              <span>All Systems Operational (99.98% Uptime)</span>
            </div>
          </div>

          {/* Quick Links */}
          <nav aria-label="Quick links" className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-widest text-amber-400">Quick Links</h4>
            <ul className="space-y-2.5">
              <li><button onClick={() => onNavigate('home')} className={linkCls}>{chevron} Home</button></li>
              <li><button onClick={() => onNavigate('about')} className={linkCls}>{chevron} About Us</button></li>
              <li><button onClick={() => onNavigate('markets')} className={linkCls}>{chevron} Markets</button></li>
              <li><button onClick={() => onNavigate('plans')} className={linkCls}>{chevron} Investment Plans</button></li>
              <li><button onClick={() => onNavigate('contact')} className={linkCls}>{chevron} Contact</button></li>
            </ul>
          </nav>

          {/* Support & Legal */}
          <nav aria-label="Support and legal" className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-widest text-amber-400">Support &amp; Legal</h4>
            <ul className="space-y-2.5">
              <li><button onClick={() => onNavigate('contact')} className={linkCls}>{chevron} Contact Support</button></li>
              <li><button onClick={() => onNavigate('terms')} className={linkCls}>{chevron} Terms &amp; Conditions</button></li>
              <li><button onClick={() => onNavigate('privacy')} className={linkCls}>{chevron} Privacy Policy</button></li>
              <li><button onClick={() => onNavigate('plans')} className={linkCls}>{chevron} Referral Program</button></li>
            </ul>
            <p className="text-[11px] leading-relaxed text-slate-400 pt-1">
              Members can reach our team instantly through Live Support inside the dashboard, or send a message from the Contact page.
            </p>
          </nav>

          {/* Contact / Support info */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-widest text-amber-400">Get In Touch</h4>
            <ul className="space-y-3 text-xs text-slate-300">
              <li className="flex items-start gap-2.5">
                <MessageSquare className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <span><strong className="block text-white">Live Support</strong>Inside your dashboard — the fastest way to reach us.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <FileText className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span><strong className="block text-white">Contact Form</strong>Send an inquiry from the Contact page and we will reply by email.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span><strong className="block text-white">Trading Sessions</strong>London 08:00–16:00 GMT<br />New York 13:00–21:00 GMT</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Risk Disclosure */}
        <div className="py-6 text-[11px] sm:text-xs text-slate-400 max-w-4xl mx-auto text-center leading-relaxed">
          <strong className="text-slate-300">Risk Disclosure:</strong> Investing in gold, silver and other commodity markets carries a high level of risk and may not be suitable for all investors. Market prices can fluctuate significantly, and past performance is not a reliable indicator of future results. Please consider your investment objectives and risk tolerance carefully, and never invest money you cannot afford to lose.
        </div>

        {/* Bottom bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-5 border-t border-slate-800/70 text-[11px] text-slate-400">
          <span className="flex items-center justify-center space-x-1">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
            <span>&copy; {new Date().getFullYear()} SR Investment. All rights reserved.</span>
          </span>
          <span className="font-bold tracking-wide text-slate-500">GOLD (XAUUSD) &bull; SILVER (XAGUSD) &bull; USDT (TRC-20)</span>
        </div>

      </div>
    </footer>
  );
}
