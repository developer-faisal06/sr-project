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
    if (!authUserId) {
      let page = 1;
      while (!authUserId) {
        const { data: usersPage, error: usersError } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
        if (usersError) throw usersError;
        const users = (usersPage as any)?.users || [];
        const match = users.find((user: any) => user.email?.toLowerCase() === cleanEmail);
        authUserId = match?.id;
        if (authUserId || usersPage.users.length < 1000) break;
        page += 1;
      }
    }

    if (!authUserId) {
      // Some legacy profiles were created before Supabase Auth registration was
      // enforced. OTP ownership has already been verified, so create the missing
      // Auth identity with the newly chosen password and link it to the profile.
      const { data: createdAuth, error: createAuthError } = await admin.auth.admin.createUser({
        email: cleanEmail,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: cleanEmail.split('@')[0],
          role: 'user'
        }
      });
      if (createAuthError) throw createAuthError;
      authUserId = createdAuth.user?.id;
    } else {
      const { error: authError } = await admin.auth.admin.updateUserById(authUserId, { password });
      if (authError) throw authError;
    }

    if (!authUserId) {
      throw new Error('Could not create or locate the Supabase Auth account.');
    }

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
