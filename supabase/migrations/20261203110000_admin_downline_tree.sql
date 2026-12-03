-- Admin Network Tree (2026-12-03): let an admin explore any user's
-- full 4-level referral tree. referral_network holds one row per
-- (ancestor, descendant) pair with the level between them, and each
-- member's direct parent is their level-1 referrer — the RPC returns
-- both so the panel can render a real tree. Admin-only: raises for
-- non-admin callers. Profiles stay RLS-locked for everyone else.

CREATE OR REPLACE FUNCTION public.admin_get_downline_tree(root_id text)
RETURNS TABLE (
  referred_id text,
  parent_id text,
  name text,
  email text,
  level integer,
  invested numeric,
  commission_earned numeric,
  status text,
  joined_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  RETURN QUERY
  SELECT rn.referred_id,
         (SELECT d.referrer_id FROM public.referral_network d
           WHERE d.referred_id = rn.referred_id AND d.level = 1 LIMIT 1),
         p.name,
         p.email,
         rn.level,
         COALESCE(p.invested, 0),
         COALESCE(rn.commission_earned, 0),
         COALESCE(p.status, 'Active'),
         p.created_at
  FROM public.referral_network rn
  JOIN public.profiles p ON p.id = rn.referred_id
  WHERE rn.referrer_id = root_id
  ORDER BY rn.level ASC, p.created_at ASC;
END $$;

REVOKE ALL ON FUNCTION public.admin_get_downline_tree(text) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_get_downline_tree(text) TO authenticated;
