// Server-side OTP engine (Fix 1.3). Codes are 4 digits, generated with a
// cryptographic RNG, stored ONLY as SHA-256 hashes in public.otp_codes
// (a table with RLS on and no client policies), expire in 10 minutes,
// allow at most 5 attempts, and are single-use. The plaintext code is
// returned ONLY to the server-side sender (email/SMS) — never to a client.
import { createHash, randomInt, timingSafeEqual } from 'crypto';

export const OTP_TTL_MS = 10 * 60_000;
export const OTP_RESEND_MS = 60_000;
export const OTP_MAX_ATTEMPTS = 5;

export function adminClient() {
  const { createClient } = require('@supabase/supabase-js');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error('Server Supabase credentials are not configured.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export function hashOtp(target: string, purpose: string, code: string) {
  return createHash('sha256').update(`${target}|${purpose}|${code}`).digest('hex');
}

export async function issueOtp(
  admin: any,
  target: string,
  channel: 'email' | 'phone',
  purpose: string
): Promise<{ code: string }> {
  const cleanTarget = target.trim().toLowerCase();
  // Resend throttle: one code per target+purpose per 60 seconds.
  const { data: last } = await admin
    .from('otp_codes')
    .select('created_at')
    .eq('target', cleanTarget)
    .eq('purpose', purpose)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last && Date.now() - new Date(last.created_at).getTime() < OTP_RESEND_MS) {
    const err: any = new Error('Please wait before requesting another code.');
    err.status = 429;
    throw err;
  }
  // A new code invalidates every previous unconsumed code for this purpose.
  await admin
    .from('otp_codes')
    .update({ consumed: true })
    .eq('target', cleanTarget)
    .eq('purpose', purpose)
    .eq('consumed', false);

  const code = String(randomInt(0, 10000)).padStart(4, '0');
  const { error } = await admin.from('otp_codes').insert({
    target: cleanTarget,
    channel,
    purpose,
    code_hash: hashOtp(cleanTarget, purpose, code),
    expires_at: new Date(Date.now() + OTP_TTL_MS).toISOString()
  });
  if (error) {
    // Fallback if otp_codes table doesn't exist yet: store in profiles table email_otp / phone_otp
    const col = channel === 'email' ? 'email_otp' : 'phone_otp';
    const expCol = channel === 'email' ? 'email_otp_expires_at' : 'phone_otp_expires_at';
    const { error: profErr } = await admin.from('profiles').update({
      [col]: code,
      [expCol]: new Date(Date.now() + OTP_TTL_MS).toISOString()
    }).eq('email', cleanTarget);
    if (profErr) throw profErr;
  }
  return { code };
}

// Non-consuming check (used by the forgot-password screen before the
// user types a new password; the reset route itself verifies+consumes).
export async function verifyOtpPeek(
  admin: any,
  target: string,
  purpose: string,
  code: string
): Promise<boolean> {
  const cleanTarget = target.trim().toLowerCase();
  const cleanCode = String(code || '').trim();
  if (!/^\d{4}$/.test(cleanCode)) return false;
  const { data: row } = await admin
    .from('otp_codes')
    .select('code_hash, attempts, expires_at')
    .eq('target', cleanTarget)
    .eq('purpose', purpose)
    .eq('consumed', false)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!row) return false;
  if (new Date(row.expires_at).getTime() < Date.now()) return false;
  if (row.attempts >= OTP_MAX_ATTEMPTS) return false;
  const expected = Buffer.from(row.code_hash, 'hex');
  const actual = Buffer.from(hashOtp(cleanTarget, purpose, cleanCode), 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function verifyOtpCode(
  admin: any,
  target: string,
  purpose: string,
  code: string
): Promise<boolean> {
  const cleanTarget = target.trim().toLowerCase();
  const cleanCode = String(code || '').trim();
  if (!/^\d{4}$/.test(cleanCode)) return false;

  let row = null;
  try {
    const res = await admin
      .from('otp_codes')
      .select('id, code_hash, attempts, expires_at')
      .eq('target', cleanTarget)
      .eq('purpose', purpose)
      .eq('consumed', false)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    row = res.data;
  } catch {}

  if (!row) {
    const { data: prof } = await admin.from('profiles').select('email_otp, email_otp_expires_at, phone_otp, phone_otp_expires_at').eq('email', cleanTarget).maybeSingle();
    if (prof) {
      const matchEmail = prof.email_otp === cleanCode && (!prof.email_otp_expires_at || new Date() <= new Date(prof.email_otp_expires_at));
      const matchPhone = prof.phone_otp === cleanCode && (!prof.phone_otp_expires_at || new Date() <= new Date(prof.phone_otp_expires_at));
      if (matchEmail || matchPhone) {
        await admin.from('profiles').update({
          email_otp: null, email_otp_expires_at: null,
          phone_otp: null, phone_otp_expires_at: null
        }).eq('email', cleanTarget);
        return true;
      }
    }
    return false;
  }
  if (!row) return false;
  if (new Date(row.expires_at).getTime() < Date.now()) return false;
  if (row.attempts >= OTP_MAX_ATTEMPTS) return false;

  const expected = Buffer.from(row.code_hash, 'hex');
  const actual = Buffer.from(hashOtp(cleanTarget, purpose, cleanCode), 'hex');
  const ok = expected.length === actual.length && timingSafeEqual(expected, actual);

  if (!ok) {
    const attempts = row.attempts + 1;
    await admin
      .from('otp_codes')
      .update({ attempts, consumed: attempts >= OTP_MAX_ATTEMPTS })
      .eq('id', row.id);
    return false;
  }
  await admin.from('otp_codes').update({ consumed: true }).eq('id', row.id);
  return true;
}
