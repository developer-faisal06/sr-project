import { NextRequest, NextResponse } from 'next/server';
import { adminClient, verifyOtpCode } from '../../../../lib/otpServer';
import { sendPasswordChangedEmail } from '../../../../lib/smtpService';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Password reset (Fix 1.1 + 1.3).
// - Step 1 (request): the client calls /api/auth/otp/send with
//   purpose 'password_reset'; the code is emailed, never returned.
// - Step 2 (this POST): the code is verified server-side against the
//   stored hash in otp_codes, then the password is updated on the
//   account that OWNS the profile. There is no universal code, no
//   default password, and no fallback account id — any missing piece
//   is an error.
// - GET always answers generically so it cannot be used to discover
//   whether an email has an account.
export async function GET() {
  return NextResponse.json({
    success: true,
    message: 'If an account exists for this email, a reset code has been sent.'
  });
}

export async function POST(request: NextRequest) {
  try {
    const { email, otp, newPassword } = await request.json();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanOtp = String(otp || '').trim();
    const password = String(newPassword || '');

    if (!cleanEmail || !/^\d{4}$/.test(cleanOtp) || password.length < 6) {
      return NextResponse.json(
        { success: false, error: 'Email, the 4-digit code, and a password of at least 6 characters are required.' },
        { status: 400 }
      );
    }

    let admin;
    try {
      admin = adminClient();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Password reset service is not configured on the server.' },
        { status: 500 }
      );
    }

    const ok = await verifyOtpCode(admin, cleanEmail, 'password_reset', cleanOtp);
    if (!ok) {
      return NextResponse.json({ success: false, error: 'Invalid or expired code.' }, { status: 400 });
    }

    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('id, auth_user_id, email, name')
      .eq('email', cleanEmail)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile) {
      return NextResponse.json({ success: false, error: 'Account not found.' }, { status: 404 });
    }

    // Resolve the auth account that owns this profile. Never create one
    // here and never fall back to a hard-coded id.
    let authUserId: string | null = profile.auth_user_id || null;
    if (authUserId) {
      const { data: linked } = await admin.auth.admin.getUserById(authUserId);
      if (!linked?.user || linked.user.email?.trim().toLowerCase() !== cleanEmail) authUserId = null;
    }
    if (!authUserId) {
      const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const found = (list?.users || []).find((u: any) => u.email?.trim().toLowerCase() === cleanEmail);
      authUserId = found?.id || null;
    }
    if (!authUserId) {
      return NextResponse.json({ success: false, error: 'No login account is linked to this email.' }, { status: 404 });
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(authUserId, {
      password,
      email_confirm: true
    });
    if (updateError) throw updateError;

    await admin
      .from('profiles')
      .update({ auth_user_id: authUserId, email_verified: true, updated_at: new Date().toISOString() })
      .eq('id', profile.id);

    // Confirmation email for the password change (trigger-gated in the
    // mailer). A mail failure must never fail the reset itself — the
    // mailer already wrote a delivery-log row either way.
    try {
      await sendPasswordChangedEmail(cleanEmail, (profile as any).name || '');
    } catch {}

    return NextResponse.json({ success: true, message: 'Password updated successfully.' });
  } catch (error: any) {
    console.error('Password reset API error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Could not update password.' }, { status: 500 });
  }
}
