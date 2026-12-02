-- 20261202020000_profiles_zero_defaults.sql
-- New profiles must start at true ZERO.
--
-- Root cause: the `profiles` table carried demo data as column defaults, so
-- every new signup (created by the handle_new_auth_user() trigger, which only
-- supplies id/auth_user_id/name/email/role/status) inherited fake money:
-- total_deposited=5000, active_investment=4500, monthly_profit=315,
-- monthly_profit_pct=7, withdrawable_balance=600, reinvestment_balance=400,
-- locked_balance=200, referral=250, available_commission=100,
-- pending_commission=150, total_orders=12, total_referrals=25,
-- team_members=78, active_referrals=22, reg_date='2025-01-15',
-- phone='+880 1712 345678'.
--
-- This migration (1) replaces those defaults with real zeros / CURRENT_DATE /
-- no phone default, and (2) surgically cleans the fake values out of existing
-- rows. Already applied to the live project (ufqdmcejmdowhqwnluom) on
-- 2026-12-02; all statements are guarded/idempotent so replaying is safe.

-- ---------------------------------------------------------------------------
-- 1. Column defaults: new profiles start at zero
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ALTER COLUMN total_deposited      SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN active_investment    SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN monthly_profit       SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN monthly_profit_pct   SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN withdrawable_balance SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN reinvestment_balance SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN locked_balance       SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN referral             SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN available_commission SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN pending_commission   SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN total_orders         SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN total_referrals      SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN team_members         SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN active_referrals     SET DEFAULT 0;
ALTER TABLE public.profiles ALTER COLUMN reg_date             SET DEFAULT CURRENT_DATE;
ALTER TABLE public.profiles ALTER COLUMN phone                DROP DEFAULT;

-- ---------------------------------------------------------------------------
-- 2. Clean existing rows (surgical, value-guarded)
-- ---------------------------------------------------------------------------

-- 2a. Fake demo phone number -> NULL (universal).
UPDATE public.profiles
SET phone = NULL
WHERE phone = '+880 1712 345678';

-- 2b. Fake registration date -> the real join date from created_at (universal).
UPDATE public.profiles
SET reg_date = created_at::date
WHERE reg_date = '2025-01-15';

-- 2c. total_orders -> real count of the user's investment_orders
--     (investment_orders.user_id references profiles.id).
UPDATE public.profiles p
SET total_orders = (SELECT count(*) FROM public.investment_orders o WHERE o.user_id = p.id);

-- 2d. Referral-count fingerprint (25/78/22) -> 0. The referral_network table
--     is empty, so no real counts exist to recompute from; referral earnings
--     live separately in referral_earned and are untouched.
UPDATE public.profiles
SET total_referrals = 0, team_members = 0, active_referrals = 0
WHERE total_referrals = 25 AND team_members = 78 AND active_referrals = 22;

-- 2e. Money fields: zero a field ONLY where it still equals its fake default
--     AND the account has no real activity (invested = 0, no investment
--     orders, no payment-gateway transactions). Accounts with real deposits
--     are never touched by this statement.
UPDATE public.profiles p
SET total_deposited      = CASE WHEN p.total_deposited = 5000      THEN 0 ELSE p.total_deposited END,
    active_investment    = CASE WHEN p.active_investment = 4500    THEN 0 ELSE p.active_investment END,
    monthly_profit       = CASE WHEN p.monthly_profit = 315        THEN 0 ELSE p.monthly_profit END,
    monthly_profit_pct   = CASE WHEN p.monthly_profit_pct = 7      THEN 0 ELSE p.monthly_profit_pct END,
    withdrawable_balance = CASE WHEN p.withdrawable_balance = 600  THEN 0 ELSE p.withdrawable_balance END,
    reinvestment_balance = CASE WHEN p.reinvestment_balance = 400  THEN 0 ELSE p.reinvestment_balance END,
    locked_balance       = CASE WHEN p.locked_balance = 200        THEN 0 ELSE p.locked_balance END,
    referral             = CASE WHEN p.referral = 250              THEN 0 ELSE p.referral END,
    available_commission = CASE WHEN p.available_commission = 100  THEN 0 ELSE p.available_commission END,
    pending_commission   = CASE WHEN p.pending_commission = 150    THEN 0 ELSE p.pending_commission END
WHERE p.invested = 0
  AND NOT EXISTS (SELECT 1 FROM public.investment_orders o WHERE o.user_id = p.id)
  AND NOT EXISTS (SELECT 1 FROM public.payment_gateway_transactions t WHERE t.user_id = p.id)
  AND (p.total_deposited = 5000 OR p.active_investment = 4500 OR p.monthly_profit = 315
       OR p.monthly_profit_pct = 7 OR p.withdrawable_balance = 600 OR p.reinvestment_balance = 400
       OR p.locked_balance = 200 OR p.referral = 250 OR p.available_commission = 100
       OR p.pending_commission = 150);
