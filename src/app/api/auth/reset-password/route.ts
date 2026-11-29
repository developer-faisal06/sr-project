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
      .select('id, auth_user_id, name, phone, email, email_otp, email_otp_expires_at')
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

    let provisionedAuthAccount = false;
    if (!authUserId) {
      // This is a legacy profile: the database profile exists, but its Auth
      // identity was never created. OTP ownership is already verified, so
      // provision the missing Auth identity for this existing profile. This
      // does not create a new profile or alter any financial/business data.
      const { data: createdAuth, error: createAuthError } = await admin.auth.admin.createUser({
        email: cleanEmail,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: profile.name || cleanEmail.split('@')[0],
          phone: profile.phone || undefined,
          role: 'user',
          legacy_profile_id: profile.id
        }
      });
      if (createAuthError) {
        if (/already registered|already exists|duplicate/i.test(createAuthError.message || '')) {
          return NextResponse.json({ success: false, error: 'An Auth account exists for this email but could not be linked automatically. Use Admin → Repair Existing Auth Link, then retry.' }, { status: 409 });
        }
        throw createAuthError;
      }
      authUserId = createdAuth.user?.id || null;
      provisionedAuthAccount = Boolean(authUserId);
    } else {
      const { error: authError } = await admin.auth.admin.updateUserById(authUserId, { password });
      if (authError) throw authError;
    }

    if (!authUserId) throw new Error('Could not provision or locate the Auth identity for this existing profile.');

    const { error: updateError } = await admin.from('profiles').update({
      auth_user_id: authUserId,
      temp_password: password,
      email_otp: null,
      email_otp_expires_at: null,
      email_verified: true,
      updated_at: new Date().toISOString()
    }).eq('id', profile.id);
    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      provisioned: provisionedAuthAccount,
      message: provisionedAuthAccount
        ? 'Your existing profile was linked to Supabase Auth and the password was updated.'
        : 'Password updated successfully.'
    });
  } catch (error: any) {
    console.error('Password reset API error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Could not update password.' }, { status: 500 });
  }
}
