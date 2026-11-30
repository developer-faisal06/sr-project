import { NextRequest, NextResponse } from 'next/server';
import { adminClient, verifyOtpCode } from '../../../../../lib/otpServer';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Phone OTP verify (Fix 1.3): compares the submitted 4-digit code
// against the stored hash in otp_codes (5 attempts max, 10-minute
// expiry, single use — all enforced in otpServer).
export async function POST(request: NextRequest) {
  try {
    const { phone, otp, purpose } = await request.json();
    const normalizedPhone = String(phone || '').replace(/[\s()-]/g, '');
    const cleanOtp = String(otp || '').trim();
    if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone) || !/^\d{4}$/.test(cleanOtp)) {
      return NextResponse.json({ success: false, error: 'Invalid phone or code.' }, { status: 400 });
    }

    const admin = adminClient();
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });

    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('id, phone')
      .eq('auth_user_id', authData.user.id)
      .maybeSingle();
    if (profileError || !profile) return NextResponse.json({ success: false, error: 'Profile not found.' }, { status: 404 });
    if (profile.phone && profile.phone !== normalizedPhone) {
      return NextResponse.json({ success: false, error: 'Phone number does not match your profile.' }, { status: 400 });
    }

    const ok = await verifyOtpCode(admin, normalizedPhone, String(purpose || 'phone_verification'), cleanOtp);
    if (!ok) return NextResponse.json({ success: false, error: 'Invalid or expired phone OTP.' }, { status: 400 });

    const { error: updateError } = await admin
      .from('profiles')
      .update({ phone_verified: true, phone_verified_at: new Date().toISOString() })
      .eq('id', profile.id);
    if (updateError) throw updateError;
    return NextResponse.json({ success: true, verified: true, message: 'Phone number verified successfully.' });
  } catch (error: any) {
    console.error('Phone OTP verify error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Could not verify phone OTP.' }, { status: 500 });
  }
}
