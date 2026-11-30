import { NextRequest, NextResponse } from 'next/server';
import { adminClient, verifyOtpCode, verifyOtpPeek } from '../../../../../lib/otpServer';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Unified OTP verification (Fix 1.3 / 2.4). Verifies a 4-digit code
// server-side against the stored hash. For purpose 'withdrawal', BOTH
// channels must verify: pass channel 'email' and 'phone' in two calls —
// when the second one succeeds, the profile's withdrawal gate timestamp
// is set, and the database trigger only allows a withdrawal row to be
// created within 5 minutes of that moment.
export async function POST(request: NextRequest) {
  try {
    const { channel, target, purpose, code, peek } = await request.json();
    const cleanPurpose = String(purpose || 'verification');
    const cleanTarget = String(target || '').trim();
    if ((channel !== 'email' && channel !== 'phone') || !cleanTarget || !code) {
      return NextResponse.json({ success: false, error: 'Channel, target and code are required.' }, { status: 400 });
    }

    const admin = adminClient();

    // Account-bound purposes require the signed-in owner.
    let profile: any = null;
    const protectedPurposes = ['withdrawal', 'settings', 'login'];
    if (protectedPurposes.includes(cleanPurpose)) {
      const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
      if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
      const { data: authData, error } = await admin.auth.getUser(token);
      if (error || !authData.user) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
      const { data } = await admin.from('profiles').select('id, email, phone').eq('auth_user_id', authData.user.id).maybeSingle();
      profile = data;
      const owned = channel === 'email' ? profile?.email : profile?.phone;
      if (!owned || owned.toLowerCase() !== cleanTarget.toLowerCase()) {
        return NextResponse.json({ success: false, error: 'This contact does not belong to your account.' }, { status: 403 });
      }
    }

    const ok = peek
      ? await verifyOtpPeek(admin, cleanTarget, cleanPurpose, String(code))
      : await verifyOtpCode(admin, cleanTarget, cleanPurpose, String(code));
    if (!ok) {
      return NextResponse.json({ success: false, error: 'Invalid or expired code.' }, { status: 400 });
    }

    if (cleanPurpose === 'withdrawal' && profile) {
      // Track which channels have verified in the last 10 minutes using
      // one-time markers stored as consumed-code timestamps per channel:
      // simplest robust gate — require both verifications to happen in
      // this same session flow: the client verifies email then phone;
      // after each success we stamp a per-channel marker column.
      const marker = channel === 'email' ? 'withdrawal_email_verified_at' : 'withdrawal_phone_verified_at';
      await admin.from('profiles').update({ [marker]: new Date().toISOString() }).eq('id', profile.id);
      const { data: fresh } = await admin
        .from('profiles')
        .select('withdrawal_email_verified_at, withdrawal_phone_verified_at')
        .eq('id', profile.id)
        .maybeSingle();
      const freshEnough = (ts: any) => ts && Date.now() - new Date(ts).getTime() < 10 * 60_000;
      if (freshEnough(fresh?.withdrawal_email_verified_at) && freshEnough(fresh?.withdrawal_phone_verified_at)) {
        await admin.from('profiles').update({ withdrawal_otp_verified_at: new Date().toISOString() }).eq('id', profile.id);
        return NextResponse.json({ success: true, withdrawalReady: true });
      }
      return NextResponse.json({ success: true, withdrawalReady: false });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'Verification failed.' }, { status: 500 });
  }
}
