export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import {
  sendDailyProfitEmail,
  sendReferralCommissionEmail,
  sendLockReleasedEmail
} from '../../../../lib/smtpService';

// Processes the DB email_queue: events that happen inside Postgres
// (daily profit credits, referral commissions) cannot send SMTP mail
// themselves, so the money functions queue rows and this route — hit
// by Vercel Cron and opportunistically from the admin dashboard —
// dispatches them through the normal template/trigger mailer, which
// also writes email_delivery_logs rows.
async function isAuthorized(req: NextRequest, admin: any) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return false;
  if (process.env.CRON_SECRET && token === process.env.CRON_SECRET) return true;
  const { data: authData, error } = await admin.auth.getUser(token);
  if (error || !authData?.user) return false;
  const { data: profile } = await admin
    .from('profiles')
    .select('role, status')
    .eq('auth_user_id', authData.user.id)
    .maybeSingle();
  return !!profile && profile.role === 'admin' && profile.status === 'Active';
}

async function processQueue(req: NextRequest) {
  try {
    const { createClient } = await import('@supabase/supabase-js');
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) {
      return NextResponse.json({ success: false, error: 'Mail service is not configured on the server.' }, { status: 500 });
    }
    const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    if (!(await isAuthorized(req, admin))) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    const { data: rows, error } = await admin
      .from('email_queue')
      .select('*')
      .eq('status', 'pending')
      .lt('attempts', 5)
      .order('created_at', { ascending: true })
      .limit(50);
    if (error) throw error;

    let sent = 0, skipped = 0, failed = 0;
    for (const row of rows || []) {
      const p = row.payload || {};
      try {
        let result: any = null;
        if (row.event_type === 'DAILY_PROFIT') {
          result = await sendDailyProfitEmail({
            to: row.recipient_email,
            name: row.recipient_name || p.name,
            amount: Number(p.amount || 0),
            currency: p.currency || 'USD',
            percent: p.percent,
            totalProfit: p.total_profit
          });
        } else if (row.event_type === 'LOCK_RELEASED') {
          result = await sendLockReleasedEmail({
            to: row.recipient_email,
            name: row.recipient_name || p.name,
            amount: Number(p.amount || 0),
            currency: p.currency || 'USD'
          });
        } else if (row.event_type === 'REFERRAL_COMMISSION') {
          result = await sendReferralCommissionEmail({
            to: row.recipient_email,
            name: row.recipient_name || p.name,
            amount: Number(p.amount || 0),
            currency: p.currency || 'USD',
            level: p.level,
            percent: p.percent,
            unlockDate: p.unlock_date
          });
        } else {
          throw new Error(`Unsupported queued event: ${row.event_type}`);
        }
        await admin.from('email_queue').update({
          status: result?.skipped ? 'skipped' : 'sent',
          processed_at: new Date().toISOString(),
          attempts: (row.attempts || 0) + 1,
          last_error: null
        }).eq('id', row.id);
        if (result?.skipped) skipped++; else sent++;
      } catch (err: any) {
        failed++;
        await admin.from('email_queue').update({
          status: (row.attempts || 0) + 1 >= 5 ? 'failed' : 'pending',
          attempts: (row.attempts || 0) + 1,
          last_error: String(err?.message || err).slice(0, 500)
        }).eq('id', row.id);
      }
    }

    return NextResponse.json({ success: true, processed: (rows || []).length, sent, skipped, failed });
  } catch (error: any) {
    console.error('API /api/cron/email-queue error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Queue processing error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) { return processQueue(req); }
export async function POST(req: NextRequest) { return processQueue(req); }
