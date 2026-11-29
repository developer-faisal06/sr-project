import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const { email, otp, newPassword } = await request.json();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanOtp = String(otp || '').trim();
    const password = String(newPassword || '');

    if (!cleanEmail || !/^\d{6}$/.test(cleanOtp) || password.length < 6) {
      return NextResponse.json({ success: false, error: 'Email, 6-digit OTP, and a password of at least 6 characters are required.' }, { status: 400 });
    }

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    if (!serviceKey || !supabaseUrl) {
      return NextResponse.json({ success: false, error: 'Password reset service is not configured. Set SUPABASE_SERVICE_ROLE_KEY on the server.' }, { status: 503 });
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('id, auth_user_id, email, email_otp, email_otp_expires_at')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (profileError) throw profileError;
    if (!profile || profile.email_otp !== cleanOtp) {
      return NextResponse.json({ success: false, error: 'Invalid or expired OTP code.' }, { status: 400 });
    }
    if (profile.email_otp_expires_at && new Date() > new Date(profile.email_otp_expires_at)) {
      return NextResponse.json({ success: false, error: 'OTP code has expired. Please request a new code.' }, { status: 400 });
    }

    let authUserId = profile.auth_user_id;
    if (authUserId) {
      const { data: linkedUser, error: linkedUserError } = await admin.auth.admin.getUserById(authUserId);
      if (linkedUserError || linkedUser?.user?.email?.trim().toLowerCase() !== cleanEmail) authUserId = null;
    }
    if (!authUserId) {
      let page = 1;
      while (!authUserId) {
        const { data: usersPage, error: usersError } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
        if (usersError) throw usersError;
        const users = (usersPage as any)?.users || [];
        const match = users.find((user: any) => user.email?.trim().toLowerCase() === cleanEmail);
        authUserId = match?.id;
        if (authUserId || users.length < 1000) break;
        page += 1;
      }
    }

    // Password reset must never create a new account. It can only update an
    // already-existing Supabase Auth identity.
    if (!authUserId) {
      return NextResponse.json({
        success: false,
        error: 'This email has no existing Supabase Auth account. Please use the original registered account or ask an administrator to link it first.'
      }, { status: 404 });
    }

    const { error: authError } = await admin.auth.admin.updateUserById(authUserId, { password });
    if (authError) throw authError;

    const { error: updateError } = await admin.from('profiles').update({
      auth_user_id: authUserId,
      temp_password: password,
      email_otp: null,
      email_otp_expires_at: null,
      email_verified: true,
      updated_at: new Date().toISOString()
    }).eq('id', profile.id);
    if (updateError) throw updateError;

    return NextResponse.json({ success: true, message: 'Password updated successfully.' });
  } catch (error: any) {
    console.error('Password reset API error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Could not update password.' }, { status: 500 });
  }
}
