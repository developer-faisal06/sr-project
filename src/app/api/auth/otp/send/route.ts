import { NextRequest, NextResponse } from 'next/server';
import { adminClient, issueOtp } from '../../../../../lib/otpServer';
import { sendOtpEmail } from '../../../../../lib/smtpService';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Unified OTP sender (Fix 1.3). Generates a 4-digit code server-side,
// stores only its hash, and dispatches it by email or SMS.
// The code is NEVER included in the response.
export async function POST(request: NextRequest) {
  try {
    const { channel, target, purpose } = await request.json();
    const cleanPurpose = String(purpose || 'verification');
    const cleanTarget = String(target || '').trim();
    if (channel !== 'email' && channel !== 'phone') {
      return NextResponse.json({ success: false, error: 'Invalid channel.' }, { status: 400 });
    }
    if (channel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTarget)) {
      return NextResponse.json({ success: false, error: 'A valid email is required.' }, { status: 400 });
    }
    if (channel === 'phone' && !/^\+[1-9]\d{7,14}$/.test(cleanTarget.replace(/[\s()-]/g, ''))) {
      return NextResponse.json({ success: false, error: 'A valid phone number with country code is required.' }, { status: 400 });
    }

    const admin = adminClient();

    // Purposes that act on an existing account require the caller to be
    // signed in as the owner of that email/phone.
    const protectedPurposes = ['withdrawal', 'settings', 'login'];
    if (protectedPurposes.includes(cleanPurpose)) {
      const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
      if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
      const { data: authData, error } = await admin.auth.getUser(token);
      if (error || !authData.user) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
      const { data: profile } = await admin
        .from('profiles')
        .select('email, phone')
        .eq('auth_user_id', authData.user.id)
        .maybeSingle();
      const owned = channel === 'email' ? profile?.email : profile?.phone;
      if (!owned || owned.toLowerCase() !== cleanTarget.toLowerCase()) {
        return NextResponse.json({ success: false, error: 'This contact does not belong to your account.' }, { status: 403 });
      }
    }

    // Forgot password: the email must belong to an existing account
    // before any code is issued (owner's rule). Other purposes (e.g.
    // registration) intentionally skip this — new emails are expected.
    if (cleanPurpose === 'password_reset' && channel === 'email') {
      const { data: existing } = await admin
        .from('profiles')
        .select('id')
        .eq('email', cleanTarget.toLowerCase())
        .maybeSingle();
      if (!existing) {
        return NextResponse.json({ success: false, error: 'No account found with this email address.' }, { status: 404 });
      }
    }

    const { code, ttlMinutes } = await issueOtp(admin, cleanTarget, channel, cleanPurpose);

    if (channel === 'email') {
      await sendOtpEmail(cleanTarget.toLowerCase(), code, cleanPurpose);
    } else {
      const phone = cleanTarget.replace(/[\s()-]/g, '');
      const { data: settings } = await admin
        .from('system_settings')
        .select('sms_intl_config, sms_provider, sms_sender_id')
        .eq('id', 'global_config')
        .maybeSingle();
      const config = settings?.sms_intl_config || {};
      const provider = config.provider || settings?.sms_provider || '';
      if (!provider || !config.enabled || !config.baseUrl || !config.apiKey) {
        return NextResponse.json({ success: false, error: 'SMS gateway is not configured by the administrator.' }, { status: 503 });
      }
      const message = `SR Investment verification code: ${code}. Valid for ${ttlMinutes} minutes.`;
      const response = await fetch(config.baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
        body: JSON.stringify({ to: phone, phone, message, text: message, sender: config.senderId || settings?.sms_sender_id || 'SR INVESTMENT' })
      });
      if (!response.ok) {
        return NextResponse.json({ success: false, error: `SMS provider rejected the request (${response.status}).` }, { status: 502 });
      }
    }

    return NextResponse.json({ success: true, message: 'Verification code sent.' });
  } catch (error: any) {
    const status = error?.status || 500;
    return NextResponse.json({ success: false, error: error?.message || 'Could not send the code.' }, { status });
  }
}
