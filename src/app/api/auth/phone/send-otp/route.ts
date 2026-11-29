import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error('Server Supabase credentials are not configured.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function POST(request: NextRequest) {
  try {
    const { phone } = await request.json();
    const normalizedPhone = String(phone || '').replace(/[\s()-]/g, '');
    if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
      return NextResponse.json({ success: false, error: 'Use a valid phone number with country code.' }, { status: 400 });
    }

    const supabase = adminClient();
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    const { data: authData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !authData.user) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });

    const { data: profile, error: profileError } = await supabase.from('profiles').select('id, phone_otp_last_sent_at').eq('auth_user_id', authData.user.id).maybeSingle();
    if (profileError || !profile) return NextResponse.json({ success: false, error: 'Profile not found.' }, { status: 404 });
    if (profile.phone_otp_last_sent_at && Date.now() - new Date(profile.phone_otp_last_sent_at).getTime() < 60_000) {
      return NextResponse.json({ success: false, error: 'Please wait before requesting another OTP.' }, { status: 429 });
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const { data: settings } = await supabase.from('system_settings').select('sms_intl_config, sms_provider, sms_sender_id').eq('id', 'global_config').maybeSingle();
    const config = settings?.sms_intl_config || {};
    const provider = config.provider || settings?.sms_provider || '';
    if (!provider || !config.enabled || !config.baseUrl || !config.apiKey) {
      return NextResponse.json({ success: false, error: 'SMS gateway is not configured. Ask an administrator to configure Laaffic or another SMS provider first.' }, { status: 503 });
    }

    const message = `SR Investment verification code: ${otp}. Valid for 10 minutes.`;
    const response = await fetch(config.baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ to: normalizedPhone, phone: normalizedPhone, message, text: message, sender: config.senderId || settings?.sms_sender_id || 'SR INVESTMENT', otp })
    });
    const responseBody = await response.json().catch(() => ({}));
    if (!response.ok || responseBody.success === false || responseBody.status === 'failed') {
      return NextResponse.json({ success: false, error: responseBody.error || `SMS provider rejected the request (${response.status}).` }, { status: 502 });
    }

    const { error: updateError } = await supabase.from('profiles').update({ phone: normalizedPhone, phone_otp: otp, phone_otp_expires_at: new Date(Date.now() + 10 * 60_000).toISOString(), phone_otp_last_sent_at: new Date().toISOString(), phone_verified: false }).eq('id', profile.id);
    if (updateError) throw updateError;
    return NextResponse.json({ success: true, message: `Verification code sent to ${normalizedPhone}` });
  } catch (error: any) {
    console.error('Phone OTP send error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Could not send phone OTP.' }, { status: 500 });
  }
}
