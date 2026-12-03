export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { sendPushToSubscriptions, type PushSubscriptionRow } from '../../../../lib/pushServer';

// Pushes every not-yet-pushed row of public.notifications to the
// recipient's browser subscriptions (native Web Push / VAPID — free,
// no third-party service). Mirrors the email-queue pattern: hit by
// Vercel Cron as a backstop and opportunistically from the app
// (NotificationCenter realtime event, admin dashboard mount, after
// admin actions) so real-world latency is seconds, not the cron gap.
//
// Addressing follows the notifications table itself:
//   recipient_type 'ALL'   -> every subscription
//   recipient_type 'ADMIN' -> subscriptions of admin profiles
//   otherwise              -> subscriptions of recipient_id (profile id)
// pushed_at is the watermark: a row is marked BEFORE sending so a
// crash mid-batch can never double-send, and rows older than 7 days
// are marked without sending (no stale alert storms on first run).
async function isAuthorized(req: NextRequest, admin: any) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return false;
  if (process.env.CRON_SECRET && token === process.env.CRON_SECRET) return true;
  // Shared secret used by the Supabase DB trigger (pg_net) so a new
  // notification row dispatches INSTANTLY, 24/7, with no client online.
  // The same value lives only in Supabase Vault + this env var.
  if (process.env.PUSH_DISPATCH_SECRET && token === process.env.PUSH_DISPATCH_SECRET) return true;
  // Any signed-in user may trigger a dispatch pass: it only delivers
  // already-created notification rows to their rightful recipients and
  // returns counts, never notification content.
  const { data: authData, error } = await admin.auth.getUser(token);
  return !error && !!authData?.user;
}

async function processQueue(req: NextRequest) {
  try {
    const { createClient } = await import('@supabase/supabase-js');
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) {
      return NextResponse.json({ success: false, error: 'Push service is not configured on the server.' }, { status: 500 });
    }
    const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    if (!(await isAuthorized(req, admin))) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    // The DB trigger POSTs { notification_id } for an instant,
    // single-row dispatch; cron/opportunistic calls omit it and sweep
    // the whole unpushed queue as the backstop.
    let targetId: any = null;
    if (req.method === 'POST') {
      try {
        const body = await req.clone().json();
        if (body?.notification_id) targetId = body.notification_id;
      } catch {}
    }

    let query = admin
      .from('notifications')
      .select('id, recipient_id, recipient_type, title, message, created_at')
      .is('pushed_at', null)
      .order('created_at', { ascending: true })
      .limit(100);
    if (targetId) query = query.eq('id', targetId);
    const { data: rows, error } = await query;
    if (error) throw error;

    let pushed = 0, skippedStale = 0, deadRemoved = 0, failed = 0;
    const staleBefore = Date.now() - 7 * 24 * 60 * 60 * 1000;

    // Subscription lookups are cached per pass.
    let allSubs: PushSubscriptionRow[] | null = null;
    let adminSubs: PushSubscriptionRow[] | null = null;
    const subCols = 'id, user_id, endpoint, p256dh, auth';
    const loadAll = async () => {
      if (!allSubs) {
        const { data } = await admin.from('push_subscriptions').select(subCols);
        allSubs = (data || []) as PushSubscriptionRow[];
      }
      return allSubs;
    };
    const loadForUser = async (userId: string) =>
      (await loadAll()).filter((s) => s.user_id === userId);
    const loadAdmins = async () => {
      if (!adminSubs) {
        const { data: profiles } = await admin.from('profiles').select('id').eq('role', 'admin');
        const ids = new Set((profiles || []).map((p: any) => p.id));
        adminSubs = (await loadAll()).filter((s) => ids.has(s.user_id));
      }
      return adminSubs;
    };

    for (const row of rows || []) {
      // Watermark first: claim the row so no concurrent pass re-sends it.
      const { data: claimed } = await admin
        .from('notifications')
        .update({ pushed_at: new Date().toISOString() })
        .eq('id', row.id)
        .is('pushed_at', null)
        .select('id');
      if (!claimed?.length) continue;

      if (new Date(row.created_at).getTime() < staleBefore) { skippedStale++; continue; }

      let targets: PushSubscriptionRow[] = [];
      if (row.recipient_type === 'ALL') targets = await loadAll();
      else if (row.recipient_type === 'ADMIN') targets = await loadAdmins();
      else if (row.recipient_id) targets = await loadForUser(row.recipient_id);
      if (!targets.length) continue;

      try {
        const res = await sendPushToSubscriptions(targets, {
          // App-like presentation: the site name prefixes the alert
          // title, e.g. "SR Investment · Deposit Approved".
          title: row.title
            ? (row.title.startsWith('SR Investment') ? row.title : `SR Investment · ${row.title}`)
            : 'SR Investment',
          body: row.message || '',
          url: '/?page=notifications',
          tag: `sr-notif-${row.id}`
        });
        pushed += res.sent;
        failed += res.failed;
        if (res.deadSubscriptionIds.length) {
          await admin.from('push_subscriptions').delete().in('id', res.deadSubscriptionIds);
          deadRemoved += res.deadSubscriptionIds.length;
          const dead = new Set(res.deadSubscriptionIds);
          allSubs = (allSubs || []).filter((s) => !dead.has(s.id));
          adminSubs = null;
        }
      } catch (err: any) {
        failed++;
        console.error('push-dispatch send error:', err?.message || err);
      }
    }

    return NextResponse.json({
      success: true,
      processed: (rows || []).length,
      pushed, skippedStale, deadRemoved, failed
    });
  } catch (error: any) {
    console.error('API /api/cron/push-dispatch error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Push dispatch error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) { return processQueue(req); }
export async function POST(req: NextRequest) { return processQueue(req); }
