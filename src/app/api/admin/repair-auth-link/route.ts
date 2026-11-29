import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error('Server Supabase credentials are not configured.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function POST(request: NextRequest) {
  try {
    const { profileId } = await request.json();
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (!token || !profileId) return NextResponse.json({ success: false, error: 'Admin authentication and profile ID are required.' }, { status: 400 });

    const admin = getAdminClient();
    const { data: caller, error: callerError } = await admin.auth.getUser(token);
    if (callerError || !caller.user) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });

    const { data: callerProfile } = await admin.from('profiles').select('role, status').eq('auth_user_id', caller.user.id).maybeSingle();
    if (callerProfile?.role !== 'admin' || callerProfile?.status !== 'Active') return NextResponse.json({ success: false, error: 'Administrator permission required.' }, { status: 403 });

    const { data: profile, error: profileError } = await admin.from('profiles').select('id, email, auth_user_id').eq('id', profileId).maybeSingle();
    if (profileError) throw profileError;
    if (!profile) return NextResponse.json({ success: false, error: 'Profile not found.' }, { status: 404 });
    if (profile.auth_user_id) return NextResponse.json({ success: true, linked: true, auth_user_id: profile.auth_user_id, message: 'Profile is already linked.' });

    let authUser: any = null;
    for (let page = 1; !authUser; page += 1) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      const users = (data as any)?.users || [];
      authUser = users.find((user: any) => user.email?.trim().toLowerCase() === profile.email?.trim().toLowerCase()) || null;
      if (authUser || users.length < 1000) break;
    }

    if (!authUser) return NextResponse.json({ success: false, linked: false, error: 'No existing Supabase Auth account matches this email. No account was created.' }, { status: 404 });

    const { error: updateError } = await admin.from('profiles').update({ auth_user_id: authUser.id, updated_at: new Date().toISOString() }).eq('id', profile.id);
    if (updateError) throw updateError;
    return NextResponse.json({ success: true, linked: true, auth_user_id: authUser.id, message: 'Existing Auth account linked successfully.' });
  } catch (error: any) {
    console.error('Repair Auth link error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Could not repair Auth link.' }, { status: 500 });
  }
}
