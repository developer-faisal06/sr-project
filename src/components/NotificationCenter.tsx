import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import { fetchNotifications, markAllNotificationsRead, markNotificationRead, markNotificationSeen, markBroadcastsRead, withBroadcastReadState, processPushQueue } from '../services/api';
import { supabase } from '../lib/supabaseClient';
import NotificationDetailModal from './NotificationDetailModal';

const ICONS: Record<string, string> = { SUPPORT: '💬', TICKET: '🎫', DEPOSIT: '💳', WITHDRAWAL: '💸', INVESTMENT: '📈', INBOX: '✉️', ACCOUNT: '👤', KYC: '🪪', SYSTEM: '🔔' };
const isOtpNotification = (item: any) => ['EMAIL_OTP', 'PHONE_OTP', 'PASSWORD_RESET_OTP', 'VERIFICATION_CODE', 'OTP'].includes(String(item?.event_type || item?.related_type || '').toUpperCase());

export default function NotificationCenter({ userId, isAdmin = false, onNavigate, onOpenNotificationsTab }: any) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [panelStyle, setPanelStyle] = useState<any>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [items, setItems] = useState<any[]>([]);
  const known = useRef(new Set()); 
  const initialized = useRef(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // The panel is rendered in a portal at the body level (below), so
  // outside taps are handled by its backdrop; here we only close on
  // Escape / viewport resize.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onResize = () => setOpen(false);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => { document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); };
  }, [open]);

  const load = async () => {
    try {
      const next = (await fetchNotifications({ recipientId: userId, isAdmin })).filter((item: any) => !isOtpNotification(item)).map((item: any) => withBroadcastReadState(item));
      const incoming = next.filter((item: any) => !known.current.has(item.id) && !item.is_read);
      next.forEach((item: any) => known.current.add(item.id));
      if (initialized.current && incoming.length) {
        const latest = incoming[0];
        if (latest.related_type === 'SUPPORT' || latest.related_type === 'TICKET') {
          window.dispatchEvent(new CustomEvent('sr:auto-open-support', { detail: { conversationId: latest.related_id, ticketId: latest.related_id } }));
        } else if (latest.related_type === 'INBOX') {
          window.dispatchEvent(new CustomEvent('sr:auto-open-inbox', { detail: { messageId: latest.related_id } }));
        }
      }
      initialized.current = true;
      setItems(next);
    } catch {}
  };

  useEffect(() => {
    load();
    // Catch up any notifications created while this user was offline
    // (e.g. DB money events) — pushes them to their other devices.
    processPushQueue().catch(() => {});
    if (!userId && !isAdmin) return undefined;
    const applyChange = (payload: any) => {
      // A brand-new notification row also needs a browser push to its
      // recipient(s) — trigger a dispatch pass (throttled server-side
      // by the pushed_at watermark; the helper self-guards re-entry).
      if (payload.eventType === 'INSERT') processPushQueue().catch(() => {});
      if (payload.eventType === 'DELETE') setItems((rows) => rows.filter((row) => row.id !== payload.old.id));
      else if (payload.eventType === 'INSERT' && !isOtpNotification(payload.new)) setItems((rows) => [withBroadcastReadState(payload.new), ...rows.filter((row) => row.id !== payload.new.id)]);
      else if (payload.eventType === 'UPDATE') setItems((rows) => rows.map((row) => row.id === payload.new.id ? withBroadcastReadState(payload.new) : row));
    };
    const filter = isAdmin ? 'recipient_type=eq.ADMIN' : 'recipient_id=eq.' + userId;
    const suffix = Math.random().toString(36).slice(2, 9);
    const channel = supabase.channel(`notifications-${userId || 'admin'}-${suffix}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter }, applyChange)
      // Broadcasts (recipient_type 'ALL') never match the per-user
      // filter above — without this second subscription, admin
      // announcements would not reach the bell/badge in real time.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: 'recipient_type=eq.ALL' }, applyChange)
      .subscribe();
    // The Notifications tab marks everything read — the bell badge
    // must clear at the same moment.
    const onReadAll = () => setItems((rows) => rows.map((row) => withBroadcastReadState({ ...row, is_read: true, is_seen: true })));
    const onChanged = () => load();
    window.addEventListener('sr:notifications-read-all', onReadAll);
    window.addEventListener('sr:notifications-changed', onChanged);
    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener('sr:notifications-read-all', onReadAll);
      window.removeEventListener('sr:notifications-changed', onChanged);
    };
  }, [userId, isAdmin]);

  const unread = items.filter((item) => !item.is_read).length;
  // Clicking a notification: mark it read, open the FULL notification
  // in a popup, and take the user to the Notifications tab (which
  // clears the remaining badge). The row stays in the list, dimmed.
  const read = async (item: any) => {
    try {
      if (item.recipient_type === 'ALL') {
        // Shared broadcast row: keep the read state per-user, locally.
        markBroadcastsRead([item.id]);
      } else {
        await markNotificationSeen(item.id);
        if (!item.is_read) await markNotificationRead(item.id);
      }
      setItems((rows) => rows.map((row) => row.id === item.id ? { ...row, is_read: true, is_seen: true } : row));
    } catch {}
    setOpen(false);
    setSelected({ ...item, is_read: true });
    if (!isAdmin && onOpenNotificationsTab) onOpenNotificationsTab();
  };

  const markAll = async () => {
    markBroadcastsRead(items.filter((row) => row.recipient_type === 'ALL').map((row) => row.id));
    await markAllNotificationsRead({ recipientId: userId, isAdmin });
    setItems((rows) => rows.map((row) => ({ ...row, is_read: true })));
  };

  // Position the panel from the bell's real on-screen rectangle:
  // full-width sheet on phones, 360px card under the bell on desktop.
  const toggle = () => {
    if (open) { setOpen(false); return; }
    const rect = btnRef.current?.getBoundingClientRect();
    const vw = window.innerWidth;
    if (rect) {
      if (vw < 640) setPanelStyle({ top: Math.max(60, rect.bottom + 8), left: 12, right: 12 });
      else setPanelStyle({ top: rect.bottom + 8, right: Math.max(12, vw - rect.right), width: 360 });
    } else {
      setPanelStyle({ top: 72, left: 12, right: 12 });
    }
    setOpen(true);
  };

  return (
    <div className='relative' ref={dropdownRef}>
      <button ref={btnRef} type='button' onClick={toggle} aria-label='Notifications' className='relative w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-[#081d45] border border-[#1b3d7d] flex items-center justify-center text-slate-200 hover:text-white shadow cursor-pointer'>
        <Bell className='w-4 h-4'/>
        {unread > 0 && <span className='absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-rose-500 text-white font-bold text-[9px] rounded-full flex items-center justify-center ring-2 ring-[#040d21]'>{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && createPortal(
        <>
          <div className='fixed inset-0 z-[200] bg-black/40 sm:bg-transparent' onClick={() => setOpen(false)} />
          <div style={panelStyle || { top: 72, left: 12, right: 12 }} className='fixed z-[201] bg-[#07193d] border border-amber-400/40 rounded-2xl shadow-2xl overflow-hidden'>
          <div className='flex items-center justify-between p-3 border-b border-[#173a78]'>
            <div>
              <p className='text-sm font-black text-white'>Notifications</p>
              <p className='text-[10px] text-slate-400'>{unread} unread</p>
            </div>
            <button type='button' onClick={markAll} className='text-[10px] text-amber-300 flex items-center gap-1 cursor-pointer hover:underline'>
              <CheckCheck className='w-3 h-3'/> Mark all read
            </button>
          </div>
          <div className='max-h-[min(420px,calc(100dvh-6rem))] overflow-y-auto overscroll-contain'>
            {items.length === 0 && <p className='p-8 text-center text-xs text-slate-500'>No notifications yet.</p>}
            {items.map((item) => (
              <button type='button' key={item.id} onClick={() => read(item)} className={'w-full text-left p-3 border-b border-[#173a78]/60 hover:bg-[#0c265e] flex gap-2 cursor-pointer ' + (item.is_read ? 'opacity-60' : 'bg-[#0c265e]/30')}>
                <span className='text-base'>{ICONS[item.category] || ICONS.SYSTEM}</span>
                <span className='min-w-0 flex-1'>
                  <span className='flex items-center justify-between gap-2'>
                    <strong className='text-xs text-white truncate'>{item.title}</strong>
                    {!item.is_read && <span className='w-2 h-2 rounded-full bg-amber-400 shrink-0'/>}
                  </span>
                  <span className='block text-[11px] text-slate-300 mt-0.5 break-words'>{item.message}</span>
                  <span className='text-[9px] text-slate-500 mt-1 flex items-center gap-1'>
                    {item.created_at ? new Date(item.created_at).toLocaleString() : ''}
                    {item.related_type && <ExternalLink className='inline w-2.5 h-2.5'/>}
                  </span>
                </span>
              </button>
            ))}
          </div>
          {onOpenNotificationsTab && (
            <button type='button' onClick={() => { setOpen(false); onOpenNotificationsTab(); }} className='w-full py-2.5 text-center text-xs font-black text-amber-300 bg-[#0c265e]/70 hover:bg-[#0c265e] border-t border-[#173a78] cursor-pointer'>
              View All
            </button>
          )}
          </div>
        </>, document.body)}
      {selected && (
        <NotificationDetailModal
          item={selected}
          onClose={() => setSelected(null)}
          onAction={onOpenNotificationsTab ? () => { setOpen(false); onOpenNotificationsTab(); } : undefined}
          actionLabel="View All"
          actionNeedsRelated={false}
        />
      )}
    </div>
  );
}
