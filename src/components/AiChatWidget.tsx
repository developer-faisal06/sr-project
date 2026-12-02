import React, { useEffect, useRef, useState } from 'react';
import { Bot, X, Send, Bell, BellOff, Check, CheckCheck, Headset, Sparkles, Loader2 } from 'lucide-react';
import { notifyError } from '../lib/notify';
import { createLiveConversation, fetchLiveMessages, fetchUserLiveConversation, getLiveGuestToken, linkGuestConversationToUser, markConversationSeen, saveLiveMessage, requestLiveAi, updateMessageStatus } from '../services/api';

const conversationKey = (user, guestToken) => user?.id ? `sr_live_support_user_conversation_id_${user.id}` : `sr_live_support_guest_conversation_id_${guestToken}`;

export default function AiChatWidget({ enabled = true, user, settings = {} }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const guestToken = getLiveGuestToken();
  const [conversationId, setConversationId] = useState(() => localStorage.getItem(conversationKey(user, guestToken)));
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const messageListRef = useRef(null);
  const stickRef = useRef(true);
  const scrollToBottom = (smooth = true) => { const list = messageListRef.current; if (list) list.scrollTo({ top: list.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }); };
  const [showNewMessage, setShowNewMessage] = useState(false);
  const [unread, setUnread] = useState(0);
  const [sound, setSound] = useState(() => localStorage.getItem('sr_live_support_sound_enabled') !== 'false');
  const knownIds = useRef(new Set());
  const firstLoad = useRef(true);
  const alertSound = () => { try { const c = new (window.AudioContext || (window as any).webkitAudioContext)(); const o = c.createOscillator(); const g = c.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(.08, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .3); o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + .3); } catch {} };

  const loadMessages = async (cid) => {
    if (!cid) return;
    try {
      const rows = await fetchLiveMessages(cid);
      const next = rows.map((row) => ({ ...row, role: row.sender_type === 'USER' ? 'user' : 'assistant', text: row.content }));
      const incoming = next.filter((row) => !knownIds.current.has(row.id) && ['AI', 'AGENT'].includes(row.sender_type));
      next.forEach((row) => knownIds.current.add(row.id));
      if (!firstLoad.current && incoming.length && !open) {
        setUnread((value) => value + incoming.length);
        if (sound) alertSound();
        if ('Notification' in window && Notification.permission === 'granted') {
          const notification = new Notification('New reply from SR Support', { body: incoming[incoming.length - 1].content, tag: 'sr-live-support' });
          notification.onclick = () => { window.focus(); window.dispatchEvent(new Event('sr:open-live-support')); notification.close(); };
        }
      }
      firstLoad.current = false;
      if (open && incoming.length) {
        const list = messageListRef.current;
        const nearBottom = !list || list.scrollHeight - list.scrollTop - list.clientHeight < 100;
        if (!nearBottom) setShowNewMessage(true);
      }
      setMessages(next);
    } catch {}
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (user?.id) await linkGuestConversationToUser({ guestToken, userId: user.id, userName: user.name, userEmail: user.email, userAvatarUrl: user.avatar_url });
        const existing = await fetchUserLiveConversation({ userId: user?.id || null, guestToken: user ? null : guestToken });
        if (active && existing?.id) { localStorage.setItem(conversationKey(user, guestToken), existing.id); setConversationId(existing.id); }
      } catch {}
    })();
    loadMessages(conversationId);
    // Poll for agent replies while the widget is open so manual support replies appear live.
    const timer = setInterval(() => { if (conversationId) loadMessages(conversationId); }, 3000);
    return () => { active = false; clearInterval(timer); };
  }, [conversationId, open, sound, user?.id]);
  useEffect(() => { if (open) { setUnread(0); if (conversationId) markConversationSeen(conversationId, 'USER').catch(() => {}); } }, [open, conversationId]);
  // Auto-scroll: opening the chat jumps to the latest message; new
  // messages follow smoothly while the user is pinned to the bottom,
  // and the user's own sends / the typing bubble always scroll down.
  // (Previously only poll-loaded messages scrolled — sends never did.)
  useEffect(() => { if (open) { stickRef.current = true; const t = setTimeout(() => scrollToBottom(false), 80); return () => clearTimeout(t); } return undefined; }, [open ]);
  useEffect(() => {
    if (!open) return undefined;
    const last = messages[messages.length - 1];
    if (stickRef.current || last?.role === 'user' || busy) {
      const frame = requestAnimationFrame(() => scrollToBottom(true));
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
  }, [messages, open, busy]);
  const toggleOpen = () => { setOpen((value) => !value); setUnread(0); };
  useEffect(() => {
    const openFromNotification = (event) => {
      const targetId = event.detail?.conversationId;
      if (targetId && targetId !== conversationId) { localStorage.setItem(conversationKey(user, guestToken), targetId); setConversationId(targetId); }
      setOpen(true); setUnread(0);
    };
    window.addEventListener('sr:open-live-support', openFromNotification);
    window.addEventListener('sr:auto-open-support', openFromNotification);
    return () => { window.removeEventListener('sr:open-live-support', openFromNotification); window.removeEventListener('sr:auto-open-support', openFromNotification); };
  }, [conversationId, user?.id, guestToken]);
  useEffect(() => {
    if (open && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }, [open]);
  const toggleSound = () => { const value = !sound; setSound(value); localStorage.setItem('sr_live_support_sound_enabled', String(value)); };

  const ensureConversation = async () => {
    if (conversationId) return conversationId;
    const conversation = await createLiveConversation({
      userId: user?.id || null,
      guestToken: user ? null : getLiveGuestToken(),
      userName: user?.name || null,
      userEmail: user?.email || null,
      userAvatarUrl: user?.avatar_url || null,
      title: user?.name ? `Support: ${user.name} (${user.id})` : 'Guest Live Support Conversation'
    });
    localStorage.setItem(conversationKey(user, guestToken), conversation.id);
    setConversationId(conversation.id);
    return conversation.id;
  };

  if (!enabled) return null;

  const send = async (event) => {
    event.preventDefault();
    const text = message.trim();
    if (!text || busy) return;
    setBusy(true);
    // Optimistic send: the user's bubble appears instantly with a
    // "Sending…" caption — nobody waits on the network to see their
    // own message. The save runs in the background and the temp
    // bubble is swapped for the saved row when it lands.
    const tempId = `temp-${Date.now()}`;
    setMessages((previous) => [...previous, { id: tempId, role: 'user', text, sender_type: 'USER', message_status: 'SENDING', pending: true }]);
    setMessage('');
    stickRef.current = true;
    let saved = null;
    try {
      const id = await ensureConversation();
      saved = await saveLiveMessage({ conversation_id: id, guest_token: user ? null : getLiveGuestToken(), sender_type: 'USER', sender_id: user?.id || null, content: text, message_status: 'SENT' });
      if (saved?.id) knownIds.current.add(saved.id);
      setMessages((previous) => previous.map((item) => item.id === tempId ? { ...saved, role: 'user', text } : item));
      // Ask the AI. The support server keeps its own model chain
      // now, so one call normally answers — and it saves its reply
      // to the database BEFORE responding, while responses are
      // still intermittently dropped on the way back. If the call
      // fails, check the conversation for the reply the server
      // already saved before asking once more (blindly re-asking
      // used to pile up duplicate replies). The reply is rendered
      // from the database via loadMessages, never appended locally,
      // so it can only ever appear once.
      const since = saved?.created_at ? new Date(saved.created_at).getTime() - 2000 : Date.now() - 5000;
      const replySaved = async () => {
        try {
          const rows = await fetchLiveMessages(id);
          return rows.some((row) => row.sender_type === 'AI' && row.provider !== 'fallback' && new Date(row.created_at).getTime() >= since);
        } catch { return false; }
      };
      let answered = false;
      let handoff = false;
      for (let attempt = 0; attempt < 2 && !answered; attempt += 1) {
        try {
          const ai = await requestLiveAi({ conversationId: id, message: text, userId: user?.id || null });
          if (ai) { answered = true; handoff = !!ai?.handoff_requested; }
        } catch { /* the reply may still have been saved — checked below */ }
        if (!answered) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          answered = await replySaved();
        }
      }
      if (answered) {
        await updateMessageStatus(saved.id, 'DELIVERED').catch(() => {});
        await loadMessages(id);
        if (handoff) setMessages((previous) => [...previous, { role: 'assistant', text: 'Your request has been forwarded to our support team. Please stay in this conversation.' }]);
      } else {
        const fallback = 'Your message was saved. Live Support is temporarily unavailable; please stay in this conversation for a response.';
        const savedFallback = await saveLiveMessage({ conversation_id: id, guest_token: user ? null : getLiveGuestToken(), sender_type: 'AI', content: fallback, provider: 'fallback', model: 'offline' });
        if (savedFallback?.id) knownIds.current.add(savedFallback.id);
        setMessages((previous) => [...previous, { ...savedFallback, role: 'assistant', text: fallback }]);
      }
    } catch (error) {
      // The save itself failed: take the optimistic bubble back out
      // and hand the user their text back so they can retry.
      setMessages((previous) => previous.filter((item) => item.id !== tempId));
      if (!saved) setMessage(text);
      notifyError('Live Support Unavailable', error?.message || 'Your message could not be saved.');
    }
    finally { setBusy(false); }
  };

  const positionClass = (settings as any).support_widget_position === 'bottom-left' ? 'left-3 bottom-24 sm:left-5 sm:bottom-5' : (settings as any).support_widget_position === 'top-left' ? 'left-3 top-3 sm:left-5 sm:top-5' : (settings as any).support_widget_position === 'top-right' ? 'right-3 top-3 sm:right-5 sm:top-5' : 'right-3 bottom-24 sm:right-5 sm:bottom-5';
  const sizeClass = (settings as any).support_widget_size === 'compact' ? 'w-[calc(100vw-2rem)] sm:w-[320px] max-w-[320px] h-[min(440px,calc(100dvh-8rem))]' : (settings as any).support_widget_size === 'large' ? 'w-[calc(100vw-2rem)] sm:w-[440px] max-w-[440px] h-[min(620px,calc(100dvh-8rem))]' : 'w-[calc(100vw-2rem)] sm:w-[360px] max-w-[360px] h-[min(500px,calc(100dvh-8rem))]';
  const radiusClass = (settings as any).support_border_radius === 'small' ? 'rounded-xl' : (settings as any).support_border_radius === 'square' ? 'rounded-none' : 'rounded-3xl';
  const animationClass = (settings as any).support_open_animation === 'fade' ? 'animate-fade-in' : (settings as any).support_open_animation === 'scale' ? 'animate-scale-in' : (settings as any).support_open_animation === 'none' ? '' : 'animate-slide-up';
  const widgetStyle = { '--support-primary': (settings as any).support_primary_color || '#071738', '--support-accent': (settings as any).support_accent_color || '#fbbf24', '--support-header': (settings as any).support_header_color || '#0e3b91', '--support-agent': (settings as any).support_agent_bubble_color || '#0c265e' };
  return (
    <div className={`fixed ${positionClass} z-[9999] w-fit pointer-events-none`} style={widgetStyle as any}>
      {open && (
        <div className={`mb-3 ${sizeClass} ${radiusClass} border border-amber-400/40 bg-[var(--support-primary)] shadow-2xl flex flex-col overflow-hidden pointer-events-auto ${animationClass}`}>
          <div className="p-4 bg-gradient-to-r from-[#0e3b91] to-[#071738] border-b border-[#173b7d] flex items-center justify-between">
            <div className="flex items-center gap-2"><div className="relative w-9 h-9 rounded-full bg-[var(--support-accent)] text-slate-950 flex items-center justify-center shrink-0">{(settings as any).support_logo_url || (settings as any).support_agent_avatar_url || (settings as any).support_ai_avatar_url ? <img src={(settings as any).support_logo_url || (settings as any).support_agent_avatar_url || (settings as any).support_ai_avatar_url} alt="Support" className="w-full h-full object-cover rounded-full" /> : <Bot className="w-5 h-5" />}<span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#0e3b91] animate-pulse" /></div><div><p className="text-sm font-black text-white">{(settings as any).live_support_label || 'Live Support'}</p><p className="text-[10px] text-emerald-300 flex items-center gap-1"><span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />Online · conversation saved</p></div></div>
            <div className="flex items-center gap-2"><button type="button" onClick={toggleSound} title="Toggle notification sound" className="text-slate-300 hover:text-white">{sound ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}</button><button onClick={() => setOpen(false)} className="text-slate-300 hover:text-white"><X className="w-5 h-5" /></button></div>
          </div>
          <div ref={messageListRef} onScroll={(event) => { const list = event.currentTarget; const near = list.scrollHeight - list.scrollTop - list.clientHeight < 80; stickRef.current = near; if (near) setShowNewMessage(false); }} className="relative flex-1 overflow-y-auto p-3 space-y-3 bg-gradient-to-b from-[#081c42] to-[#050f27]">{showNewMessage && <button type="button" onClick={() => { setShowNewMessage(false); stickRef.current = true; scrollToBottom(true); }} className="sticky top-1 z-10 mx-auto block rounded-full bg-amber-400 px-3 py-1 text-[10px] font-black text-slate-950 shadow-lg">↓ New message</button>}{messages.length === 0 && <p className="text-center text-xs text-slate-400 py-10">Ask anything about SR Investment.</p>}{messages.map((item, index) => <div key={item.id || index} className={`flex gap-2 items-end ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}>{item.role !== 'user' && <div className="w-6 h-6 rounded-full bg-[var(--support-accent)] text-slate-950 flex items-center justify-center shrink-0 overflow-hidden">{(settings as any).support_ai_avatar_url ? <img src={(settings as any).support_ai_avatar_url} alt="" className="w-full h-full object-cover" /> : item.sender_type === 'AGENT' ? <Headset className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}</div>}<div className={`max-w-[85%] min-w-0 break-words rounded-2xl px-3 py-2 text-xs leading-relaxed shadow ${item.role === 'user' ? 'bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 shadow-amber-500/10' : 'bg-gradient-to-br from-[#16336d] to-[var(--support-agent)] text-slate-100 border border-white/5'}`}>{item.quoted_content && <div className="mb-2 rounded-lg border-l-2 border-amber-300/70 bg-black/15 px-2 py-1.5 text-[10px] leading-snug opacity-80"><span className="block font-black text-amber-200">Replying to your message</span><span className="block truncate">“{item.quoted_content}”</span></div>}{item.role === 'user' && !item.pending && (item.message_status === 'DELIVERED' || item.message_status === 'SEEN' ? <CheckCheck className="inline-block w-3.5 h-3.5 mr-1 align-[-3px] text-emerald-700" /> : <Check className="inline-block w-3.5 h-3.5 mr-1 align-[-3px] text-slate-700" />)}{item.text}{item.role === 'user' && item.pending && <span className="mt-1 flex items-center gap-1 text-[9px] font-bold tracking-wide text-slate-700"><Loader2 className="w-2.5 h-2.5 animate-spin" />Sending…</span>}{item.role !== 'user' && (item.sender_type === 'AGENT' || item.sender_type === 'AI') && <div className="mt-1 text-[9px] font-semibold tracking-wide text-slate-400">{item.sender_type === 'AGENT' ? 'Agent Support' : 'AI Support'}</div>}</div>{item.role === 'user' && <div className="w-6 h-6 rounded-full bg-[#173a78] text-amber-300 flex items-center justify-center shrink-0 text-[10px] font-black">{(user?.name || 'Guest').trim().charAt(0).toUpperCase()}</div>}</div>)}{busy && <div className="flex gap-2 justify-start items-end"><div className="w-6 h-6 rounded-full bg-[var(--support-accent)] text-slate-950 flex items-center justify-center shrink-0"><Sparkles className="w-3.5 h-3.5" /></div><div className="bg-gradient-to-br from-[#16336d] to-[var(--support-agent)] border border-white/5 rounded-2xl px-3 py-2.5 flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-slate-300 animate-bounce" style={{ animationDelay: '0ms' }} /><span className="w-1.5 h-1.5 rounded-full bg-slate-300 animate-bounce" style={{ animationDelay: '150ms' }} /><span className="w-1.5 h-1.5 rounded-full bg-slate-300 animate-bounce" style={{ animationDelay: '300ms' }} /><span className="ml-1 text-[10px] text-slate-400">Support is typing…</span></div></div>}</div>
          <form onSubmit={send} className="p-3 border-t border-[#173b7d] flex gap-2"><input value={(message ?? '')} onChange={(e) => setMessage(e.target.value)} placeholder="Ask Live Support..." className="flex-1 min-w-0 px-3 py-2.5 min-h-[44px] rounded-xl bg-[#030c1f] border border-[#173a78] text-white text-base sm:text-sm" /><button disabled={busy} className="w-11 h-11 shrink-0 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center"><Send className="w-4 h-4" /></button></form>
        </div>
      )}
      <button type="button" onClick={toggleOpen} className="group relative w-12 h-12 sm:w-14 sm:h-14 rounded-full pointer-events-auto text-slate-950 shadow-2xl flex items-center justify-center hover:scale-105 active:scale-95 transition" style={{ background: `linear-gradient(135deg, ${(settings as any).support_accent_color || '#fbbf24'}, #f97316)` }} aria-label="Open Live Support">{!open && (settings as any).support_button_animation !== 'none' && <span className="absolute inset-0 rounded-full bg-white/25 animate-ping [animation-duration:2.2s]" />}<span className="relative">{open ? <X className="w-6 h-6" /> : <Headset className="w-6 h-6" />}</span>{!open && <span className="hidden sm:block absolute right-full mr-3 whitespace-nowrap rounded-full bg-[#07193d] border border-amber-400/40 px-3 py-1.5 text-xs font-bold text-white shadow-xl opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition pointer-events-none">Chat with us</span>}{unread > 0 && <span className="absolute -right-1 -top-1 min-w-5 h-5 px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center border-2 border-[#071738] animate-bounce">{unread > 9 ? '9+' : unread}</span>}</button>
    </div>
  );
}
