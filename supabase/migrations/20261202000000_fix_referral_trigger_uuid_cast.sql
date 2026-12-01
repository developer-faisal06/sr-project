-- ============================================================
-- FIX: create_referral_commission_lock_on_signup() compared
-- profiles.id (text) with NEW.id (uuid) using <>, and passed
-- NEW.id (uuid) into text parameters. Postgres has no
-- text <> uuid operator, so EVERY auth.users INSERT failed
-- with "Database error creating new user" — registration was
-- completely broken on the live DB. Cast NEW.id to text.
-- (Applied to the live project 2026-12-02; verified by
-- creating a test auth user and signing in successfully.)
-- ============================================================

CREATE OR REPLACE FUNCTION public.create_referral_commission_lock_on_signup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
declare referrer_id text; default_commission numeric := 0;
begin
  select id into referrer_id from public.profiles where lower(email) = lower(coalesce(new.raw_user_meta_data->>'referred_by',''));
  if referrer_id is not null and referrer_id <> new.id::text then
    perform public.create_referral_commission_lock(referrer_id, new.id::text, default_commission, new.id::text);
  end if;
  return new;
end;
$fn$;
