
-- Ensure columns exist before the Auth trigger references them.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone_otp TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone_otp_expires_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS kyc_status TEXT DEFAULT 'NOT_STARTED';

-- Ensure Auth-created profiles carry registration phone metadata and zero financial defaults.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_profile_id TEXT := 'SR' || floor(random() * 900000 + 100000)::text;
BEGIN
  INSERT INTO public.profiles (id, auth_user_id, name, email, phone, role, status, account_tier, balance, invested, profit, today_profit, total_profit, referral_earned, withdrawable_balance, reinvestment_balance, locked_balance, locked_deposit, locked_profit, email_verified, phone_verified, kyc_status)
  VALUES (new_profile_id, NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)), lower(NEW.email), NULLIF(NEW.raw_user_meta_data->>'phone', ''), 'user', 'Active', 'PROSPECT', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, false, false, 'NOT_STARTED')
  ON CONFLICT (email) DO UPDATE SET auth_user_id = EXCLUDED.auth_user_id, phone = COALESCE(EXCLUDED.phone, public.profiles.phone);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'handle_new_auth_user error: %', SQLERRM;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Registration phone, verification timestamps, financial defaults and OTP notification cleanup.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS kyc_verified_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone_otp_last_sent_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone_otp_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email_otp_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.system_settings ADD COLUMN IF NOT EXISTS sms_intl_config JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS total_deposited NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS active_capital NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS locked_balance NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS locked_deposit NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS locked_profit NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS locked_referral_commission NUMERIC NOT NULL DEFAULT 0;

UPDATE public.profiles SET
  balance = COALESCE(balance, 0), invested = COALESCE(invested, 0), profit = COALESCE(profit, 0),
  referral_earned = COALESCE(referral_earned, 0), total_deposited = COALESCE(total_deposited, 0),
  active_capital = COALESCE(active_capital, 0), locked_balance = COALESCE(locked_balance, 0),
  locked_deposit = COALESCE(locked_deposit, 0), locked_profit = COALESCE(locked_profit, 0),
  locked_referral_commission = COALESCE(locked_referral_commission, 0),
  email_verified = COALESCE(email_verified, false), phone_verified = COALESCE(phone_verified, false);

-- OTP codes are delivery secrets, not activity notifications.
DELETE FROM public.notifications
WHERE upper(COALESCE(event_type, '')) IN ('EMAIL_OTP', 'PHONE_OTP', 'PASSWORD_RESET_OTP', 'VERIFICATION_CODE')
   OR upper(COALESCE(related_type, '')) IN ('OTP', 'EMAIL_OTP', 'PHONE_OTP');

ALTER TABLE public.profiles REPLICA IDENTITY FULL;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;
ALTER TABLE public.user_kyc_profiles REPLICA IDENTITY FULL;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.user_kyc_profiles;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;

-- Keep OTP delivery out of the general notification feed.
CREATE OR REPLACE FUNCTION public.send_email_verification_otp(target_email text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE generated_otp text := floor(random() * 900000 + 100000)::text; target_user_id text;
BEGIN
  SELECT id INTO target_user_id FROM public.profiles WHERE lower(email) = lower(target_email) LIMIT 1;
  IF target_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Profile not found');
  END IF;
  UPDATE public.profiles SET email_otp = generated_otp, email_otp_expires_at = now() + interval '15 minutes', email_verified = false WHERE id = target_user_id;
  RETURN jsonb_build_object('success', true, 'otp', generated_otp, 'email', lower(target_email));
END; $$;
REVOKE ALL ON FUNCTION public.send_email_verification_otp(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.send_email_verification_otp(text) TO authenticated, anon;


NOTIFY pgrst, 'reload schema';
