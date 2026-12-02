export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';


import { NextRequest, NextResponse } from 'next/server';
import {
  sendOtpEmail,
  sendDepositApprovedEmail,
  sendWithdrawalApprovedEmail,
  sendWithdrawalRejectedEmail,
  sendKycApprovedEmail,
  sendKycRejectedEmail,
  sendTicketReplyEmail,
  sendWelcomeEmail,
  sendDepositRequestedEmail,
  sendDepositRejectedEmail,
  sendDailyProfitEmail,
  sendWithdrawalRequestedEmail,
  sendReferralCommissionEmail,
  sendEmail,
  getSmtpConfig
} from '../../../lib/smtpService';

// Events a signed-in user may trigger ONLY for their own account
// (the deposit/withdrawal they just submitted, their own welcome mail).
const SELF_SERVICE_TYPES = ['WELCOME', 'DEPOSIT_REQUESTED', 'WITHDRAWAL_REQUESTED'];

export async function POST(req: NextRequest) {
  try {
    // Fix 1.5: this route sends mail from the site's own SMTP — it must
    // never be callable anonymously. Status/transaction emails and the
    // SMTP test are ADMIN-only. OTP mail goes through
    // /api/auth/otp/send, where the code is generated server-side.
    const { createClient } = await import('@supabase/supabase-js');
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) {
      return NextResponse.json({ success: false, error: 'Mail service is not configured on the server.' }, { status: 500 });
    }
    const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    const { data: callerProfile } = await admin
      .from('profiles')
      .select('role, status, email')
      .eq('auth_user_id', authData.user.id)
      .maybeSingle();
    const isAdmin = !!callerProfile && callerProfile.role === 'admin' && callerProfile.status === 'Active';

    const body = await req.json();
    const { type, payload } = body;

    if (!type || !payload) {
      return NextResponse.json({ success: false, error: 'Missing type or payload' }, { status: 400 });
    }

    if (!isAdmin) {
      // Non-admin callers: only self-service events, only to their own email.
      const callerEmail = String(callerProfile?.email || authData.user.email || '').toLowerCase();
      const targetEmail = String(payload?.to || '').toLowerCase();
      const allowed = !!callerProfile && callerProfile.status === 'Active'
        && SELF_SERVICE_TYPES.includes(type)
        && callerEmail !== '' && targetEmail === callerEmail;
      if (!allowed) {
        return NextResponse.json({ success: false, error: 'Admin access required.' }, { status: 403 });
      }
    }
    if (type === 'OTP') {
      return NextResponse.json(
        { success: false, error: 'OTP emails are sent only via /api/auth/otp/send.' },
        { status: 410 }
      );
    }

    let result: any = null;

    switch (type) {
      case 'OTP':
        if (!payload.email || !payload.otp) {
          return NextResponse.json({ success: false, error: 'Missing email or otp' }, { status: 400 });
        }
        result = await sendOtpEmail(payload.email, payload.otp, payload.purpose || 'Verification');
        break;

      case 'DEPOSIT_APPROVED':
        if (!payload.to || !payload.amount) {
          return NextResponse.json({ success: false, error: 'Missing recipient email or amount' }, { status: 400 });
        }
        result = await sendDepositApprovedEmail({
          to: payload.to,
          name: payload.name,
          amount: payload.amount,
          currency: payload.currency || 'USD',
          planName: payload.planName,
          orderId: payload.orderId
        });
        break;

      case 'WITHDRAWAL_APPROVED':
        if (!payload.to || !payload.amount) {
          return NextResponse.json({ success: false, error: 'Missing recipient email or amount' }, { status: 400 });
        }
        result = await sendWithdrawalApprovedEmail({
          to: payload.to,
          name: payload.name,
          amount: payload.amount,
          currency: payload.currency || 'USD',
          gateway: payload.gateway,
          account: payload.account,
          reference: payload.reference
        });
        break;

      case 'WITHDRAWAL_REJECTED':
        if (!payload.to) {
          return NextResponse.json({ success: false, error: 'Missing recipient email' }, { status: 400 });
        }
        result = await sendWithdrawalRejectedEmail({
          to: payload.to,
          name: payload.name,
          amount: payload.amount,
          currency: payload.currency || 'USD',
          reason: payload.reason
        });
        break;

      case 'WELCOME':
        if (!payload.to) {
          return NextResponse.json({ success: false, error: 'Missing recipient email' }, { status: 400 });
        }
        result = await sendWelcomeEmail({ to: payload.to, name: payload.name });
        break;

      case 'DEPOSIT_REQUESTED':
        if (!payload.to || !payload.amount) {
          return NextResponse.json({ success: false, error: 'Missing recipient email or amount' }, { status: 400 });
        }
        result = await sendDepositRequestedEmail({
          to: payload.to,
          name: payload.name,
          amount: payload.amount,
          currency: payload.currency || 'USD',
          gateway: payload.gateway,
          orderId: payload.orderId
        });
        break;

      case 'DEPOSIT_REJECTED':
        if (!payload.to || !payload.amount) {
          return NextResponse.json({ success: false, error: 'Missing recipient email or amount' }, { status: 400 });
        }
        result = await sendDepositRejectedEmail({
          to: payload.to,
          name: payload.name,
          amount: payload.amount,
          currency: payload.currency || 'USD',
          reason: payload.reason,
          orderId: payload.orderId
        });
        break;

      case 'DAILY_PROFIT':
        if (!payload.to || !payload.amount) {
          return NextResponse.json({ success: false, error: 'Missing recipient email or amount' }, { status: 400 });
        }
        result = await sendDailyProfitEmail({
          to: payload.to,
          name: payload.name,
          amount: payload.amount,
          currency: payload.currency || 'USD',
          percent: payload.percent,
          totalProfit: payload.totalProfit
        });
        break;

      case 'WITHDRAWAL_REQUESTED':
        if (!payload.to || !payload.amount) {
          return NextResponse.json({ success: false, error: 'Missing recipient email or amount' }, { status: 400 });
        }
        result = await sendWithdrawalRequestedEmail({
          to: payload.to,
          name: payload.name,
          amount: payload.amount,
          currency: payload.currency || 'USD',
          gateway: payload.gateway,
          account: payload.account
        });
        break;

      case 'REFERRAL_COMMISSION':
        if (!payload.to || !payload.amount) {
          return NextResponse.json({ success: false, error: 'Missing recipient email or amount' }, { status: 400 });
        }
        result = await sendReferralCommissionEmail({
          to: payload.to,
          name: payload.name,
          amount: payload.amount,
          currency: payload.currency || 'USD',
          level: payload.level,
          percent: payload.percent,
          unlockDate: payload.unlockDate
        });
        break;

      case 'KYC_APPROVED':
        if (!payload.to) {
          return NextResponse.json({ success: false, error: 'Missing recipient email' }, { status: 400 });
        }
        result = await sendKycApprovedEmail({
          to: payload.to,
          name: payload.name
        });
        break;

      case 'KYC_REJECTED':
        if (!payload.to) {
          return NextResponse.json({ success: false, error: 'Missing recipient email' }, { status: 400 });
        }
        result = await sendKycRejectedEmail({
          to: payload.to,
          name: payload.name,
          reason: payload.reason
        });
        break;

      case 'TICKET_REPLY':
        if (!payload.to) {
          return NextResponse.json({ success: false, error: 'Missing recipient email' }, { status: 400 });
        }
        result = await sendTicketReplyEmail({
          to: payload.to,
          name: payload.name,
          subject: payload.subject,
          message: payload.message
        });
        break;

      case 'TEST':
        if (!payload.to) {
          return NextResponse.json({ success: false, error: 'Missing test recipient email' }, { status: 400 });
        }
        // Fix 1.5: the test email must never disclose SMTP host/port or
        // any other server configuration details.
        result = await sendEmail({
          to: payload.to,
          subject: '[SR Investment] SMTP Configuration Test Successful',
          html: `
            <h2 style="color: #34d399; margin-top: 0;">SMTP Test Successful</h2>
            <p>Your SMTP mail server configuration is fully functional and successfully connected.</p>
            <p>Automated verification emails, OTP codes, and transaction approval notices will now be sent through this SMTP server.</p>
          `
        });
        break;

      default:
        return NextResponse.json({ success: false, error: `Unsupported email type: ${type}` }, { status: 400 });
    }

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('API /api/send-email error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'SMTP dispatch error' }, { status: 500 });
  }
}
