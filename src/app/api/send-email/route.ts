export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';


import { NextRequest, NextResponse } from 'next/server';
import {
  sendOtpEmail,
  sendDepositApprovedEmail,
  sendWithdrawalApprovedEmail,
  sendWithdrawalRejectedEmail,
  sendKycApprovedEmail,
  sendEmail,
  getSmtpConfig
} from '../../../lib/smtpService';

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
      .select('role, status')
      .eq('auth_user_id', authData.user.id)
      .maybeSingle();
    if (!callerProfile || callerProfile.role !== 'admin' || callerProfile.status !== 'Active') {
      return NextResponse.json({ success: false, error: 'Admin access required.' }, { status: 403 });
    }

    const body = await req.json();
    const { type, payload } = body;

    if (!type || !payload) {
      return NextResponse.json({ success: false, error: 'Missing type or payload' }, { status: 400 });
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

      case 'KYC_APPROVED':
        if (!payload.to) {
          return NextResponse.json({ success: false, error: 'Missing recipient email' }, { status: 400 });
        }
        result = await sendKycApprovedEmail({
          to: payload.to,
          name: payload.name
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
