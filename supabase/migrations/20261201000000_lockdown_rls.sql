-- ============================================================
-- FIX 1.2 (SR-PROJECT COMPLETE GUIDE): Lock down Row Level Security.
-- Enables RLS on EVERY public table, drops every "public all" /
-- using(true) policy, and installs owner-row + admin policies.
-- Safe to run on the live database; idempotent.
-- ============================================================

-- Helper: the caller's own profile id (profiles.id is TEXT; auth uid is UUID).
CREATE OR REPLACE FUNCTION public.current_profile_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.profiles WHERE auth_user_id = auth.uid() LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.current_profile_id() FROM public;
GRANT EXECUTE ON FUNCTION public.current_profile_id() TO authenticated, anon;

-- Helper: is the caller an active admin? (wraps the existing private.is_admin())
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN COALESCE((SELECT private.is_admin()), false);
EXCEPTION WHEN OTHERS THEN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid() AND role = 'admin' AND status = 'Active'
  );
END;
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM public;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, anon;

-- 1) Enable RLS on every public table + drop every permissive-true policy.
DO $$
DECLARE t record; p record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    FOR p IN
      SELECT policyname FROM pg_policies
      WHERE schemaname = 'public' AND tablename = t.tablename
        AND (qual = 'true' OR with_check = 'true')
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', p.policyname, t.tablename);
    END LOOP;
    -- Admin can manage everything (used by the admin panel with an admin login).
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'admin_all', t.tablename);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin())',
      'admin_all', t.tablename);
  END LOOP;
END $$;

-- 2) Owner-row policies for user-data tables (created only when the
--    table + owner column actually exist in this database).
DO $$
DECLARE
  cfg record;
  has_table boolean;
  has_col boolean;
BEGIN
  FOR cfg IN
    SELECT * FROM (VALUES
      ('profiles', 'auth_user_id', 'uuid'),
      ('withdrawals', 'user_id', 'profile'),
      ('payout_accounts', 'user_id', 'profile'),
      ('notifications', 'recipient_id', 'profile'),
      ('daily_profit_logs', 'user_id', 'profile'),
      ('investment_orders', 'user_id', 'profile'),
      ('financial_ledger', 'user_id', 'profile'),
      ('payment_gateway_transactions', 'user_id', 'profile'),
      ('active_investments', 'user_id', 'profile'),
      ('user_withdrawal_locks', 'user_id', 'profile'),
      ('user_kyc_profiles', 'user_id', 'profile'),
      ('kyc_submissions', 'user_id', 'profile'),
      ('support_tickets', 'user_id', 'profile'),
      ('referral_commission_locks', 'referrer_id', 'profile')
    ) AS v(tbl, col, kind)
  LOOP
    SELECT EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=cfg.tbl) INTO has_table;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema='public' AND table_name=cfg.tbl AND column_name=cfg.col) INTO has_col;
    IF has_table AND has_col THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'owner_select', cfg.tbl);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'owner_insert', cfg.tbl);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'owner_update', cfg.tbl);
      IF cfg.kind = 'uuid' THEN
        EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (%I = auth.uid())', 'owner_select', cfg.tbl, cfg.col);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT WITH CHECK (%I = auth.uid())', 'owner_insert', cfg.tbl, cfg.col);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE USING (%I = auth.uid()) WITH CHECK (%I = auth.uid())', 'owner_update', cfg.tbl, cfg.col, cfg.col);
      ELSE
        EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (%I = public.current_profile_id())', 'owner_select', cfg.tbl, cfg.col);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT WITH CHECK (%I = public.current_profile_id())', 'owner_insert', cfg.tbl, cfg.col);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE USING (%I = public.current_profile_id()) WITH CHECK (%I = public.current_profile_id())', 'owner_update', cfg.tbl, cfg.col, cfg.col);
      END IF;
    END IF;
  END LOOP;
END $$;

-- 3) Public read-only catalogues (display data only; writes stay admin-only
--    through the admin_all policy above).
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['investment_plans','payment_gateways','pages','faqs'] LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=tbl) THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'public_read', tbl);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (true)', 'public_read', tbl);
    END IF;
  END LOOP;
END $$;

-- 4) Settings: signed-in users may read configuration (the app needs it);
--    anonymous visitors may not. Secrets no longer live in this table
--    (see migration 20261201030000 which strips them out).
DROP POLICY IF EXISTS "auth_read_settings" ON public.system_settings;
CREATE POLICY "auth_read_settings" ON public.system_settings
  FOR SELECT TO authenticated USING (true);

-- 5) Table privileges: anonymous role gets no write access anywhere it was
--    force-granted by the old "expose" migrations.
REVOKE INSERT, UPDATE, DELETE ON public.payment_gateways FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.withdrawals FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.payout_accounts FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.system_settings FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.notifications FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.daily_profit_logs FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.investment_orders FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.financial_ledger FROM anon;
