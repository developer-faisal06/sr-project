-- ============================================================
-- Fix Auth Trigger so new user registration never throws "Database error saving new user"
-- Run this in Supabase SQL Editor
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_profile_id TEXT;
  user_full_name TEXT;
BEGIN
  new_profile_id := 'SR' || floor(random() * 900000 + 100000)::text;
  user_full_name := COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1));

  BEGIN
    INSERT INTO public.profiles (
      id,
      auth_user_id,
      name,
      email,
      role,
      status,
      balance,
      invested,
      profit,
      today_profit,
      total_profit,
      referral_earned,
      withdrawable_balance,
      reinvestment_balance,
      locked_deposit,
      locked_profit
    )
    VALUES (
      new_profile_id,
      NEW.id,
      user_full_name,
      lower(NEW.email),
      'user',
      'Active',
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0
    )
    ON CONFLICT (email) DO UPDATE
      SET auth_user_id = EXCLUDED.auth_user_id,
          name = COALESCE(NULLIF(public.profiles.name, ''), EXCLUDED.name);
  EXCEPTION WHEN OTHERS THEN
    RAISE LOG 'Error in handle_new_auth_user: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.handle_new_auth_user() TO authenticated, anon, service_role;
