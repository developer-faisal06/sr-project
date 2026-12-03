import React from 'react';
import { ChevronRight, Home } from 'lucide-react';

// Page title bar — Style 6 "Split Pill", chosen by Noman 2026-12-03
// from the 10-style mockups: page title on the left, a small
// breadcrumb (Home › Page) inside a gold-edged pill on the right;
// on phones the pill wraps under the title. Sits at the top of
// every public page, replacing the old "Back to home" button —
// the pill's Home link is the way back.
export default function PageTitleBar({ title, onBackHome }: { title: string; onBackHome?: () => void }) {
  return (
    <div className="w-full bg-[#071738] border-b border-[#173b7d]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h1 className="text-xl sm:text-2xl font-black text-white">{title}</h1>
        <nav aria-label="Breadcrumb" className="inline-flex items-center gap-1.5 rounded-full bg-[#030c1f] border border-amber-400/40 px-3.5 py-1.5 text-[11px] sm:text-xs">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1 font-bold text-amber-300 hover:text-amber-200 transition cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" /> Home
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
          <span className="font-bold text-white">{title}</span>
        </nav>
      </div>
    </div>
  );
}
