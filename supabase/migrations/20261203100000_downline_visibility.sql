-- Downline visibility for the user Referral panel (2026-12-03).
--
-- Problem: after the RLS hardening (20261202050000), profiles are
-- own/admin-only and referral_network has no SELECT policy at all,
-- so a normal user's Referral panel could not show WHO joined under
-- them — fetchDownlineMembers() fell back to commission locks and
-- displayed the member's profile ID instead of their name, with
-- invested $0.
--
-- Fix: one narrow SECURITY DEFINER RPC that returns ONLY the safe
-- fields of the CALLER'S OWN downline (name, level, invested,
-- commission earned from them, account status, join date). No email
-- or other private profile data is exposed, and profiles /
-- referral_network RLS stays exactly as hardened.

CREATE OR REPLACE FUNCTION public.get_my_downline()
RETURNS TABLE (
  referred_id text,
  name text,
  level integer,
  invested numeric,
  commission_earned numeric,
  status text,
  joined_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT rn.referred_id,
         p.name,
         rn.level,
         COALESCE(p.invested, 0),
         COALESCE(rn.commission_earned, 0),
         COALESCE(p.status, 'Active'),
         p.created_at
  FROM public.referral_network rn
  JOIN public.profiles p ON p.id = rn.referred_id
  WHERE rn.referrer_id = private.current_profile_id()
  ORDER BY rn.level ASC, p.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.get_my_downline() FROM public;
GRANT EXECUTE ON FUNCTION public.get_my_downline() TO authenticated;
