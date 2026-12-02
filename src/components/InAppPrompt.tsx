// @ts-nocheck
'use client';

import React, { useEffect, useRef, useState } from 'react';

// Promise-based in-app replacement for native window.prompt(). Native
// prompt() is suppressed in WebView/in-app browsers and auto-dismissed
// (returns null) under browser automation, which silently aborted every
// flow gated on it — deposit approve/reject notes, KYC rejection reasons,
// lock-release reasons, OTP entry, the SMTP test address. inAppPrompt()
// renders a real modal instead and resolves with the entered text, or
// null when the user cancels/closes (same contract as window.prompt).
//
// Usage: const value = await inAppPrompt({ title, label, defaultValue });
// Render <InAppPromptHost /> once near the app root (done in App.tsx).

let pendingResolve = null;

export function inAppPrompt({ title = 'Input Required', label = '', defaultValue = '', placeholder = '', confirmText = 'Confirm', multiline = false, inputMode = undefined } = {}): Promise<string | null> {
  return new Promise<string | null>((resolve) => {
    // A second prompt supersedes a still-open one: cancel the first.
    if (pendingResolve) {
      const prev = pendingResolve;
      pendingResolve = null;
      prev(null);
    }
    pendingResolve = resolve;
    window.dispatchEvent(new CustomEvent('sr:in-app-prompt', {
      detail: { title, label, defaultValue, placeholder, confirmText, multiline, inputMode }
    }));
  });
}

function settlePrompt(value) {
  if (pendingResolve) {
    const resolve = pendingResolve;
    pendingResolve = null;
    resolve(value);
  }
}

export function InAppPromptHost() {
  const [prompt, setPrompt] = useState(null);
  const [value, setValue] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    const open = (event) => {
      setPrompt(event.detail || {});
      setValue(event.detail?.defaultValue || '');
    };
    window.addEventListener('sr:in-app-prompt', open);
    return () => window.removeEventListener('sr:in-app-prompt', open);
  }, []);

  useEffect(() => {
    if (prompt && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select?.();
    }
  }, [prompt]);

  if (!prompt) return null;

  const close = (result) => {
    setPrompt(null);
    settlePrompt(result);
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" onClick={() => close(null)}>
      <div className="bg-[#051330] border-2 border-amber-400/40 rounded-3xl p-6 max-w-md w-full shadow-2xl text-left" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-base font-black text-white">{prompt.title}</h3>
        {prompt.label && <p className="text-xs text-slate-300 mt-2 whitespace-pre-line">{prompt.label}</p>}
        {prompt.multiline ? (
          <textarea
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={prompt.placeholder}
            rows={3}
            className="w-full mt-4 px-3.5 py-2.5 rounded-xl bg-[#030a1a] border border-[#173b7d] text-white focus:outline-none focus:border-amber-400 text-base sm:text-xs"
          />
        ) : (
          <input
            ref={inputRef}
            type="text"
            inputMode={prompt.inputMode}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={prompt.placeholder}
            onKeyDown={(e) => { if (e.key === 'Enter') close(value); }}
            className="w-full mt-4 px-3.5 py-2.5 rounded-xl bg-[#030a1a] border border-[#173b7d] text-white focus:outline-none focus:border-amber-400 text-base sm:text-xs"
          />
        )}
        <div className="flex justify-end gap-3 pt-5">
          <button
            type="button"
            onClick={() => close(null)}
            className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold hover:bg-slate-700 transition cursor-pointer text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => close(value)}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 text-slate-950 font-black shadow-lg hover:brightness-110 transition cursor-pointer text-xs"
          >
            {prompt.confirmText || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default InAppPromptHost;
