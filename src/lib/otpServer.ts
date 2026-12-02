// Server-side OTP engine (Fix 1.3). Codes are 4 digits, generated with a
// cryptographic RNG, stored ONLY as SHA-256 hashes in public.otp_codes
// (a table with RLS on and no client policies), allow at most 5 attempts,
// and are single-use. The plaintext code is returned ONLY to the
// server-side sender (email/SMS) — never to a client.
//
// Expiry is an admin setting (system_settings.otp_expiry_minutes,
// default 2 minutes, editable in System Config > Email Design & OTP
// Timing). For password_reset there is deliberately NO resend throttle:
// submitting the email again issues a fresh code with a fresh timer and
// invalidates the old one, exactly as the owner specified. Other
// purposes keep a 60-second anti-spam throttle.
import { createHash, randomInt, timingSafeEqual } from 'crypto';

export const OTP_DEFAULT_TTL_MINUTES = 2;
export const OTP_RESEND_MS = 60_000;
export const OTP_MAX_ATTEMPTS = 5;

export async function getOtpTtlMinutes(admin: any): Promise<number> {
  try {
    const { data } = await admin
      .from('system_settings')
      .select('otp_expiry_minutes')
      .eq('id', 'global_config')
      .maybeSingle();
    const n = Number(data?.otp_expiry_minutes);
    if (Number.isFinite(n) && n >= 1 && n <= 30) return Math.floor(n);
  } catch {}
  return OTP_DEFAULT_TTL_MINUTES;
}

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
): Promise<{ code: string; ttlMinutes: number }> {
  const cleanTarget = target.trim().toLowerCase();
  // Resend throttle: one code per target+purpose per 60 seconds —
  // except password_reset, where a fresh submission must always issue
  // a fresh code with a fresh timer (the account-exists check in the
  // send route is the abuse gate there).
  if (purpose !== 'password_reset') {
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
  }
  // A new code invalidates every previous unconsumed code for this purpose.
  await admin
    .from('otp_codes')
    .update({ consumed: true })
    .eq('target', cleanTarget)
    .eq('purpose', purpose)
    .eq('consumed', false);

  const ttlMinutes = await getOtpTtlMinutes(admin);
  const code = String(randomInt(0, 10000)).padStart(4, '0');
  const { error } = await admin.from('otp_codes').insert({
    target: cleanTarget,
    channel,
    purpose,
    code_hash: hashOtp(cleanTarget, purpose, code),
    expires_at: new Date(Date.now() + ttlMinutes * 60_000).toISOString()
  });
  if (error) {
    // No plaintext fallback: the legacy profiles.email_otp / phone_otp
    // columns were dropped by migration 20261201010000_otp_rebuild, and
    // verifyOtpPeek never checked them — a code stored there could be
    // emailed successfully yet NEVER verify, silently trapping users in
    // the forgot-password flow. Fail loudly instead so a missing
    // otp_codes table (migration not applied) surfaces as a send error.
    throw error;
  }
  return { code, ttlMinutes };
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

  // otp_codes is the ONLY code store (the plaintext profiles fallback was
  // removed: it ignored `purpose`, so e.g. a phone code could satisfy an
  // email password_reset check, and its columns no longer exist after
  // migration 20261201010000_otp_rebuild).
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
