import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const { phone, otp } = await request.json();
    const normalizedPhone = String(phone || '').replace(/[\s()-]/g, '');
    const cleanOtp = String(otp || '').trim();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) throw new Error('Server Supabase credentials are not configured.');
    if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone) || !/^\d{6}$/.test(cleanOtp)) return NextResponse.json({ success: false, error: 'Invalid phone or OTP.' }, { status: 400 });

    const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });

    const { data: profile, error: profileError } = await admin.from('profiles').select('id, phone, phone_otp, phone_otp_expires_at').eq('auth_user_id', authData.user.id).maybeSingle();
    if (profileError || !profile) return NextResponse.json({ success: false, error: 'Profile not found.' }, { status: 404 });
    if (profile.phone !== normalizedPhone || profile.phone_otp !== cleanOtp || (profile.phone_otp_expires_at && new Date() > new Date(profile.phone_otp_expires_at))) return NextResponse.json({ success: false, error: 'Invalid or expired phone OTP.' }, { status: 400 });

    const { error: updateError } = await admin.from('profiles').update({ phone_verified: true, phone_verified_at: new Date().toISOString(), phone_otp: null, phone_otp_expires_at: null }).eq('id', profile.id);
    if (updateError) throw updateError;
    return NextResponse.json({ success: true, verified: true, message: 'Phone number verified successfully.' });
  } catch (error: any) {
    console.error('Phone OTP verify error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Could not verify phone OTP.' }, { status: 500 });
  }
}
