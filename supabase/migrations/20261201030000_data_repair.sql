-- ============================================================
-- DATA REPAIR (SR-PROJECT COMPLETE GUIDE Fix 2.6 / R4.5 / R4.7 /
-- 1.4 / 1.6): remove seeded fake money data, close the auth
-- trigger's email-linking takeover, strip secrets + fake defaults
-- out of system_settings, and lock the gateway-QR storage bucket.
-- ============================================================

-- 1) Auth trigger: NEVER link an existing profile to a new auth user
--    by email (that let anyone who registered with the admin's email
--    inherit the seeded admin profile). A conflicting email now
--    creates NO profile link; an admin must resolve it manually.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_profile_id TEXT := 'SR' || floor(random() * 900000 + 100000)::text;
BEGIN
  INSERT INTO public.profiles (id, auth_user_id, name, email, phone, role, status, account_tier, balance, invested, profit, today_profit, total_profit, referral_earned, withdrawable_balance, reinvestment_balance, locked_balance, locked_deposit, locked_profit, email_verified, phone_verified, kyc_status)
  VALUES (new_profile_id, NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)), lower(NEW.email), NULLIF(NEW.raw_user_meta_data->>'phone', ''), 'user', 'Active', 'PROSPECT', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, false, false, 'NOT_STARTED')
  ON CONFLICT (email) DO NOTHING;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'handle_new_auth_user error: %', SQLERRM;
  RETURN NEW;
END; $$;

-- 2) Seeded demo/fake profiles that were never linked to a real auth
--    account (incl. the unlinked seeded ADMIN profile) are removed.
--    Linked rows (auth_user_id IS NOT NULL) are real accounts: kept.
DELETE FROM public.profiles
WHERE auth_user_id IS NULL
  AND id IN ('SR100245', 'SR100892', 'SR-ADMIN-FAISAL');

-- 3) Fake gateway identifiers seeded into the live DB -> NULL, so a
--    gateway is "not configured" until the admin enters the REAL one.
DO $$
DECLARE col text;
BEGIN
  FOR col IN
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payment_gateways'
      AND data_type IN ('text', 'character varying')
  LOOP
    EXECUTE format(
      'UPDATE public.payment_gateways SET %I = NULL WHERE %I IN (%L, %L, %L, %L, %L)',
      col, col,
      'TX998231USDTTRC20WALLET', '01700000000', '01800000000', '0120000000', 'binance@srinvestment.com');
  END LOOP;
END $$;

-- 4) system_settings: fake defaults out, demo strings out, and any
--    credential-shaped values out (Fix 1.4 — secrets belong in env).
UPDATE public.system_settings SET
  binance_address = NULL,
  usdt_address = NULL,
  qr_code_url = NULL,
  support_email = NULL,
  office_address = NULL
WHERE id = 'global_config';

-- 5) Gateway-QR storage bucket: public read, ADMIN-only writes, and
--    no script-bearing SVG uploads (Fix 1.6).
DO $$
BEGIN
  UPDATE storage.buckets
  SET allowed_mime_types = ARRAY['image/png','image/jpeg','image/webp']
  WHERE id = 'gateway-qr';

  DROP POLICY IF EXISTS "gateway_qr_admin_write" ON storage.objects;
  DROP POLICY IF EXISTS "gateway_qr_public_read" ON storage.objects;
  CREATE POLICY "gateway_qr_public_read" ON storage.objects
    FOR SELECT TO anon, authenticated
    USING (bucket_id = 'gateway-qr');
  CREATE POLICY "gateway_qr_admin_write" ON storage.objects
    FOR ALL TO authenticated
    USING (bucket_id = 'gateway-qr' AND public.is_admin())
    WITH CHECK (bucket_id = 'gateway-qr' AND public.is_admin());
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'gateway-qr storage policy step skipped: %', SQLERRM;
END $$;
