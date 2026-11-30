-- ============================================================
-- FIX 1.3 (SR-PROJECT COMPLETE GUIDE): Rebuild OTP storage.
-- - OTPs live ONLY as SHA-256 hashes in a server-only table.
-- - The old RPCs that RETURNED the OTP to the caller are dropped.
-- - Plaintext OTP columns and the plaintext temp_password column
--   are removed from profiles.
-- OTP generation/sending/verification now happens in the Next.js
-- server routes (/api/auth/otp/send, /api/auth/otp/verify,
-- /api/auth/phone/*, /api/auth/reset-password) using the
-- service-role key — the code is never returned to any client.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target text NOT NULL,            -- email (lowercased) or phone (E.164)
  channel text NOT NULL CHECK (channel IN ('email','phone')),
  purpose text NOT NULL,           -- register | login | password_reset | withdrawal | settings
  code_hash text NOT NULL,         -- sha256(target|purpose|code) hex — never the code itself
  attempts integer NOT NULL DEFAULT 0,
  consumed boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS otp_codes_lookup_idx
  ON public.otp_codes (target, purpose, created_at DESC);

-- Server-only: RLS on, NO policies for anon/authenticated.
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.otp_codes FROM anon, authenticated;

-- Drop every legacy OTP function that returned or compared plaintext codes.
DROP FUNCTION IF EXISTS public.send_email_verification_otp(text);
DROP FUNCTION IF EXISTS public.send_phone_verification_otp(text);
DROP FUNCTION IF EXISTS public.verify_email_otp(text);
DROP FUNCTION IF EXISTS public.verify_phone_otp(text);
DROP FUNCTION IF EXISTS public.verify_password_reset_otp(text, text);

-- Remove plaintext OTP storage + plaintext temp password from profiles.
ALTER TABLE public.profiles DROP COLUMN IF EXISTS email_otp;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS phone_otp;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS temp_password;

-- Withdrawal gate: set by the server OTP-verify route after BOTH channels
-- verify; the withdrawals trigger (migration 20261201020000) requires it
-- to be fresh (< 5 minutes) before any withdrawal row can be created.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS withdrawal_otp_verified_at timestamptz;
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS withdrawal_email_verified_at timestamptz;
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS withdrawal_phone_verified_at timestamptz;
