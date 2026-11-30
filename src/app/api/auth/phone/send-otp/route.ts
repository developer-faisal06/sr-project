import { NextRequest, NextResponse } from 'next/server';
import { adminClient, issueOtp } from '../../../../../lib/otpServer';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Phone OTP send (Fix 1.3): 4-digit code from a cryptographic RNG,
// stored only as a hash in otp_codes, dispatched by SMS. The code is
// never stored on the profile and never returned to the client.
export async function POST(request: NextRequest) {
  try {
    const { phone, purpose } = await request.json();
    const normalizedPhone = String(phone || '').replace(/[\s()-]/g, '');
    if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
      return NextResponse.json({ success: false, error: 'Use a valid phone number with country code.' }, { status: 400 });
    }

    const admin = adminClient();
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });

    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('id')
      .eq('auth_user_id', authData.user.id)
      .maybeSingle();
    if (profileError || !profile) return NextResponse.json({ success: false, error: 'Profile not found.' }, { status: 404 });

    const { data: settings } = await admin
      .from('system_settings')
      .select('sms_intl_config, sms_provider, sms_sender_id')
      .eq('id', 'global_config')
      .maybeSingle();
    const config = settings?.sms_intl_config || {};
    const provider = config.provider || settings?.sms_provider || '';
    if (!provider || !config.enabled || !config.baseUrl || !config.apiKey) {
      return NextResponse.json({ success: false, error: 'SMS gateway is not configured. Ask an administrator to configure an SMS provider first.' }, { status: 503 });
    }

    const { code } = await issueOtp(admin, normalizedPhone, 'phone', String(purpose || 'phone_verification'));

    const message = `SR Investment verification code: ${code}. Valid for 10 minutes.`;
    const response = await fetch(config.baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ to: normalizedPhone, phone: normalizedPhone, message, text: message, sender: config.senderId || settings?.sms_sender_id || 'SR INVESTMENT' })
    });
    const responseBody = await response.json().catch(() => ({}));
    if (!response.ok || responseBody.success === false || responseBody.status === 'failed') {
      return NextResponse.json({ success: false, error: responseBody.error || `SMS provider rejected the request (${response.status}).` }, { status: 502 });
    }

    await admin.from('profiles').update({ phone: normalizedPhone, phone_verified: false }).eq('id', profile.id);
    return NextResponse.json({ success: true, message: `Verification code sent to ${normalizedPhone}` });
  } catch (error: any) {
    const status = error?.status || 500;
    return NextResponse.json({ success: false, error: error?.message || 'Could not send phone OTP.' }, { status });
  }
}
