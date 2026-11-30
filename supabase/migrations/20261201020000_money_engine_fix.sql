-- ============================================================
-- PHASE 2 (SR-PROJECT COMPLETE GUIDE): Money engine correctness.
-- Fix 2.1 plan rates · Fix 2.2 referral 4 levels LOCKED · Fix R1
-- single approval path · Fix 2.3 min withdrawal $20 · Fix 2.4/ R5.2
-- withdrawal can reach PAID · Fix 2.5 profit: per-plan snapshot %,
-- Dhaka date, ÷30 with day-30 remainder, idempotent, NOT straight
-- into withdrawable balance · Fix R5.4 unlocks actually scheduled ·
-- Fix R3 money functions no longer callable by the public.
-- ============================================================

-- ---------- Settings: locked defaults + new admin-editable keys ----------
ALTER TABLE public.system_settings ADD COLUMN IF NOT EXISTS min_withdrawal numeric NOT NULL DEFAULT 20;
ALTER TABLE public.system_settings ADD COLUMN IF NOT EXISTS weekly_off_days text NOT NULL DEFAULT '5,6';
ALTER TABLE public.system_settings ADD COLUMN IF NOT EXISTS email_otp_on boolean NOT NULL DEFAULT true;
ALTER TABLE public.system_settings ADD COLUMN IF NOT EXISTS phone_otp_on boolean NOT NULL DEFAULT true;
ALTER TABLE public.system_settings ADD COLUMN IF NOT EXISTS deposit_lock_working_days integer NOT NULL DEFAULT 30;

UPDATE public.system_settings SET
  referral_lock_working_days = 30,
  deposit_lock_working_days = 30,
  lock_timezone = 'Asia/Dhaka',
  min_deposit = 200,
  min_withdrawal = 20,
  lvl1_commission = COALESCE(lvl1_commission, 15),
  lvl2_commission = COALESCE(lvl2_commission, 10),
  lvl3_commission = COALESCE(lvl3_commission, 5),
  lvl4_commission = COALESCE(lvl4_commission, 1)
WHERE id = 'global_config';

-- ---------- Fix 2.1: plan rates 6/8/10 + Custom ----------
UPDATE public.investment_plans SET roi = '~ 6%',  amount = '$200'   WHERE id = 'starter';
UPDATE public.investment_plans SET roi = '~ 8%',  amount = '$500'   WHERE id = 'popular';
UPDATE public.investment_plans SET roi = '~ 10%', amount = '$1,000' WHERE id = 'premium';
INSERT INTO public.investment_plans (id, name, amount, roi, badge_color, btn_color, popular, sort_order)
VALUES ('custom', 'Custom Plan', '$200 - $100,000', '~ 6-12%', 'bg-amber-600', 'bg-amber-600 hover:bg-amber-700', FALSE, 4)
ON CONFLICT (id) DO UPDATE SET roi = EXCLUDED.roi, amount = EXCLUDED.amount;

ALTER TABLE public.investment_orders ADD COLUMN IF NOT EXISTS roi_percent numeric;
ALTER TABLE public.active_investments ADD COLUMN IF NOT EXISTS roi_percent numeric;
ALTER TABLE public.daily_profit_logs ADD COLUMN IF NOT EXISTS investment_id bigint;
ALTER TABLE public.daily_profit_logs ADD COLUMN IF NOT EXISTS profit_date date;
ALTER TABLE public.daily_profit_logs ADD COLUMN IF NOT EXISTS released boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS daily_profit_logs_investment_date_uniq
  ON public.daily_profit_logs (investment_id, profit_date) WHERE investment_id IS NOT NULL;

-- Plan % for an order: snapshot at approval. Custom interpolates
-- linearly across $200 (6%) .. $100,000 (12%).
CREATE OR REPLACE FUNCTION public.plan_roi_percent(p_plan_id text, p_amount numeric)
RETURNS numeric LANGUAGE plpgsql STABLE AS $$
BEGIN
  CASE lower(coalesce(p_plan_id, ''))
    WHEN 'starter' THEN RETURN 6;
    WHEN 'popular' THEN RETURN 8;
    WHEN 'premium' THEN RETURN 10;
    WHEN 'custom' THEN
      RETURN round((6 + 6 * LEAST(1, GREATEST(0, (COALESCE(p_amount,200) - 200) / 99800.0)))::numeric, 4);
    ELSE RETURN 8;
  END CASE;
END $$;

-- The depositor's upline at a given level, from the recorded referral
-- chain (signup locks first, approval network second). The per-deposit
-- typed "referral_id" is NEVER trusted for money (Fix R9.1).
CREATE OR REPLACE FUNCTION public.upline_at_level(p_user_id text, p_level int)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE cur text := p_user_id; nxt text; i int;
BEGIN
  FOR i IN 1..p_level LOOP
    SELECT referrer_id INTO nxt FROM public.referral_commission_locks
      WHERE referred_user_id = cur ORDER BY created_at ASC LIMIT 1;
    IF nxt IS NULL THEN
      SELECT referrer_id INTO nxt FROM public.referral_network
        WHERE referred_id = cur ORDER BY created_at ASC LIMIT 1;
    END IF;
    IF nxt IS NULL OR nxt = cur THEN RETURN NULL; END IF;
    cur := nxt;
  END LOOP;
  RETURN cur;
END $$;
REVOKE ALL ON FUNCTION public.upline_at_level(text, int) FROM public;

-- ---------- Fix R1 + 2.2: ONE approval path, everything exactly once ----------
CREATE OR REPLACE FUNCTION public.admin_approve_investment_order(target_order_id BIGINT, review_note TEXT DEFAULT NULL)
RETURNS public.investment_orders
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  approved_order public.investment_orders;
  lock_days INTEGER := 30;
  approval_date date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  roi_pct numeric;
  inv_id bigint;
  lvl int;
  up_id text;
  pct numeric;
  comm numeric;
  unlock_d date;
BEGIN
  IF NOT (SELECT private.is_admin()) THEN
    RAISE EXCEPTION 'Only an administrator can approve an investment order';
  END IF;

  SELECT * INTO approved_order FROM public.investment_orders WHERE id = target_order_id FOR UPDATE;
  IF approved_order.id IS NULL THEN RAISE EXCEPTION 'Investment order not found'; END IF;
  IF approved_order.status NOT IN ('Pending', 'UNDER_REVIEW') THEN
    RAISE EXCEPTION 'Investment order already processed';
  END IF;
  -- Fix R11: minimum investment $200 enforced at approval too.
  IF approved_order.amount < 200 THEN
    RAISE EXCEPTION 'Deposit is below the $200 minimum investment';
  END IF;

  SELECT COALESCE(deposit_lock_working_days, 30) INTO lock_days FROM public.system_settings WHERE id = 'global_config';
  roi_pct := public.plan_roi_percent(approved_order.plan_id, approved_order.amount);
  unlock_d := public.add_working_days(approval_date, COALESCE(lock_days, 30));

  UPDATE public.investment_orders
  SET status = 'Approved', approved_at = now(),
      admin_note = NULLIF(TRIM(COALESCE(review_note, '')), ''),
      roi_percent = roi_pct
  WHERE id = target_order_id
  RETURNING * INTO approved_order;

  -- Active investment row with the % snapshot (was previously created
  -- by client JS with a hard-coded '10%').
  INSERT INTO public.active_investments (user_id, plan_id, invested_amount, monthly_roi, roi_percent, status, start_date, expiry_date)
  VALUES (approved_order.user_id, approved_order.plan_id, approved_order.amount, roi_pct::text || '%', roi_pct, 'Active', now(), (unlock_d::timestamptz))
  RETURNING id INTO inv_id;

  -- Profile totals — incremented HERE and nowhere else (Fix R1).
  UPDATE public.profiles SET
    total_deposited = COALESCE(total_deposited, 0) + approved_order.amount,
    invested = COALESCE(invested, 0) + approved_order.amount,
    active_capital = COALESCE(active_capital, 0) + approved_order.amount,
    active_investment = COALESCE(active_investment, 0) + approved_order.amount,
    locked_deposit = COALESCE(locked_deposit, 0) + approved_order.amount,
    locked_balance = COALESCE(locked_balance, 0) + approved_order.amount,
    first_deposit_approved_at = COALESCE(first_deposit_approved_at, now()),
    deposit_unlock_at = unlock_d
  WHERE id = approved_order.user_id;

  -- EVERY approved deposit gets its own 30-working-day lock (Day 0 =
  -- approval day), not only the first one.
  INSERT INTO public.user_withdrawal_locks (user_id, lock_type, source_id, principal_amount, approved_at, lock_start_date, lock_days, unlock_date, status)
  VALUES (approved_order.user_id, 'FIRST_DEPOSIT', approved_order.id::text, approved_order.amount, now(), approval_date, COALESCE(lock_days, 30), unlock_d, 'ACTIVE');

  IF approved_order.payment_transaction_id IS NOT NULL THEN
    UPDATE public.payment_gateway_transactions
    SET status = 'Approved', reviewed_at = now(),
        admin_note = NULLIF(TRIM(COALESCE(review_note, '')), '')
    WHERE id = approved_order.payment_transaction_id;
  END IF;

  INSERT INTO public.financial_ledger (user_id, event_type, amount, currency, locked_after, reference_id, reason, created_by)
  VALUES (approved_order.user_id, 'DEPOSIT_LOCKED', approved_order.amount,
          COALESCE(approved_order.currency, 'USD'), approved_order.amount,
          approved_order.id::text, 'Approved deposit order', auth.uid());

  INSERT INTO public.notifications (recipient_id, recipient_type, category, event_type, title, message, related_id, related_type)
  VALUES (approved_order.user_id, 'USER', 'DEPOSIT', 'DEPOSIT_APPROVED', 'Deposit Approved!',
          'Your deposit of $' || approved_order.amount || ' has been verified and your investment is now active.',
          approved_order.id::text, 'DEPOSIT');

  -- Fix 2.2: referral — ALL 4 levels, LOCKED, from the recorded chain.
  FOR lvl IN 1..4 LOOP
    up_id := public.upline_at_level(approved_order.user_id, lvl);
    EXIT WHEN up_id IS NULL;
    SELECT CASE lvl WHEN 1 THEN COALESCE(lvl1_commission,15) WHEN 2 THEN COALESCE(lvl2_commission,10)
                    WHEN 3 THEN COALESCE(lvl3_commission,5) ELSE COALESCE(lvl4_commission,1) END
      INTO pct FROM public.system_settings WHERE id = 'global_config';
    comm := round(approved_order.amount * COALESCE(pct, 0) / 100.0, 2);
    IF comm > 0 THEN
      INSERT INTO public.referral_commission_locks (referrer_id, referred_user_id, referral_id, commission_amount, lock_days, unlock_date, status, lock_start_date)
      VALUES (up_id, approved_order.user_id, approved_order.user_id, comm, COALESCE(lock_days,30), unlock_d, 'LOCKED', approval_date);
      INSERT INTO public.referral_network (referrer_id, referred_id, level, commission_earned)
      VALUES (up_id, approved_order.user_id, lvl, comm);
      UPDATE public.profiles SET
        referral_earned = COALESCE(referral_earned, 0) + comm,
        locked_referral_commission = COALESCE(locked_referral_commission, 0) + comm,
        locked_balance = COALESCE(locked_balance, 0) + comm
      WHERE id = up_id;
      INSERT INTO public.financial_ledger (user_id, event_type, amount, currency, reference_id, reason, created_by)
      VALUES (up_id, 'REFERRAL_COMMISSION_LOCKED', comm, COALESCE(approved_order.currency,'USD'),
              'REF-DEP-' || approved_order.id::text,
              'Level ' || lvl || ' (' || pct || '%) referral reward (locked 30 working days)', auth.uid());
    END IF;
  END LOOP;

  RETURN approved_order;
END $$;

-- ---------- Fix R3: lock down the callable money functions ----------
-- create_referral_commission_lock: admin/service only + 30-day default.
CREATE OR REPLACE FUNCTION public.create_referral_commission_lock(
  target_referrer_id text, target_referred_user_id text, target_amount numeric, target_referral_id text default null
)
RETURNS public.referral_commission_locks
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE referral_days integer; lock_row public.referral_commission_locks;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT (SELECT private.is_admin()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF target_referrer_id = target_referred_user_id OR target_amount <= 0 THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.referral_commission_locks WHERE referred_user_id = target_referred_user_id AND referrer_id = target_referrer_id AND status <> 'REVERSED') THEN RETURN NULL; END IF;
  SELECT COALESCE(referral_lock_working_days, 30) INTO referral_days FROM public.system_settings WHERE id = 'global_config';
  INSERT INTO public.referral_commission_locks (referrer_id, referred_user_id, referral_id, commission_amount, lock_days, unlock_date)
  VALUES (target_referrer_id, target_referred_user_id, target_referral_id, target_amount, COALESCE(referral_days,30), public.add_working_days((now() AT TIME ZONE 'Asia/Dhaka')::date, COALESCE(referral_days,30)))
  RETURNING * INTO lock_row;
  RETURN lock_row;
END $$;
REVOKE ALL ON FUNCTION public.create_referral_commission_lock(text, text, numeric, text) FROM public, anon;
DO $$ BEGIN
  REVOKE ALL ON FUNCTION public.release_due_working_day_locks() FROM public, anon, authenticated;
EXCEPTION WHEN undefined_function THEN NULL; END $$;
DO $$ BEGIN
  REVOKE ALL ON FUNCTION public.refresh_working_day_lock_counters() FROM public, anon, authenticated;
EXCEPTION WHEN undefined_function THEN NULL; END $$;

-- ---------- Fix 2.5 + R5.1: daily profit, rewritten ----------
-- Per-investment snapshot %, Dhaka date, ÷30 with day-30 remainder so
-- 30 credits total EXACTLY capital × %. Profit goes to locked_profit
-- (released with the deposit lock) — never straight to withdrawable.
CREATE OR REPLACE FUNCTION public.admin_credit_daily_profits(monthly_roi numeric default null)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r record;
  p_date date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  monthly numeric; base numeric; daily numeric; prior int; credited int := 0; prof record; new_log_id bigint;
BEGIN
  -- Callable by cron/service (no user session) or by an admin only.
  IF auth.uid() IS NOT NULL AND NOT (SELECT private.is_admin()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  FOR r IN
    SELECT ai.id AS inv_id, ai.user_id, ai.invested_amount,
           COALESCE(ai.roi_percent, public.plan_roi_percent(ai.plan_id, ai.invested_amount)) AS pct,
           p.name AS user_name
    FROM public.active_investments ai
    JOIN public.profiles p ON p.id = ai.user_id
    WHERE ai.status = 'Active' AND p.status = 'Active' AND ai.invested_amount > 0
  LOOP
    monthly := round(r.invested_amount * r.pct / 100.0, 2);
    base := round(monthly / 30.0, 2);
    SELECT count(*) INTO prior FROM public.daily_profit_logs WHERE investment_id = r.inv_id;
    IF (prior % 30) = 29 THEN daily := monthly - 29 * base; ELSE daily := base; END IF;

    INSERT INTO public.daily_profit_logs (user_id, user_name, active_capital, monthly_roi_percent, daily_profit_amount, investment_id, profit_date)
    VALUES (r.user_id, r.user_name, r.invested_amount, r.pct, daily, r.inv_id, p_date)
    ON CONFLICT (investment_id, profit_date) WHERE investment_id IS NOT NULL DO NOTHING
    RETURNING id INTO new_log_id;
    IF new_log_id IS NULL THEN CONTINUE; END IF;  -- already credited today: idempotent

    UPDATE public.profiles SET
      today_profit = daily,
      total_profit = COALESCE(total_profit, 0) + daily,
      profit = COALESCE(profit, 0) + daily,
      locked_profit = COALESCE(locked_profit, 0) + daily,
      locked_balance = COALESCE(locked_balance, 0) + daily,
      last_profit_credited_date = p_date,
      updated_at = now()
    WHERE id = r.user_id
    RETURNING total_profit INTO prof;

    INSERT INTO public.financial_ledger (user_id, event_type, amount, currency, reference_id, reason, created_by)
    VALUES (r.user_id, 'DAILY_PROFIT', daily, 'USD', 'INV-' || r.inv_id || '-' || p_date::text,
            'Daily profit (' || r.pct || '% monthly ÷ 30). Total profit so far: $' || COALESCE(prof.total_profit, daily), NULL);

    INSERT INTO public.notifications (recipient_id, recipient_type, category, event_type, title, message, related_id, related_type)
    VALUES (r.user_id, 'USER', 'INVESTMENT', 'DAILY_PROFIT_CREDITED', 'Daily Profit Credited!',
            'Today''s profit: +$' || daily || '. Total profit so far: $' || COALESCE(prof.total_profit, daily) || '.',
            r.inv_id::text, 'INVESTMENT');
    credited := credited + 1;
  END LOOP;
  RETURN credited;
END $$;
REVOKE ALL ON FUNCTION public.admin_credit_daily_profits(numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_credit_daily_profits(numeric) TO authenticated; -- body enforces admin

-- ---------- Fix R5.4: unlocks, implemented + scheduled ----------
CREATE OR REPLACE FUNCTION public.release_due_locks()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE today_d date := (now() AT TIME ZONE 'Asia/Dhaka')::date; n int := 0; r record; profit_sum numeric;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT (SELECT private.is_admin()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- Deposit locks (+ the profit those investments accrued)
  FOR r IN SELECT * FROM public.user_withdrawal_locks
           WHERE status = 'ACTIVE' AND unlock_date IS NOT NULL AND unlock_date <= today_d FOR UPDATE LOOP
    UPDATE public.user_withdrawal_locks SET status = 'RELEASED', released_at = now() WHERE id = r.id;
    SELECT COALESCE(sum(daily_profit_amount), 0) INTO profit_sum
      FROM public.daily_profit_logs d
      JOIN public.active_investments ai ON ai.id = d.investment_id
      WHERE ai.user_id = r.user_id AND d.released = false
        AND ai.start_date::date <= r.lock_start_date;
    UPDATE public.daily_profit_logs SET released = true
      WHERE user_id = r.user_id AND released = false
        AND investment_id IN (SELECT id FROM public.active_investments WHERE user_id = r.user_id AND start_date::date <= r.lock_start_date);
    UPDATE public.profiles SET
      locked_deposit = GREATEST(0, COALESCE(locked_deposit,0) - r.principal_amount),
      locked_profit = GREATEST(0, COALESCE(locked_profit,0) - profit_sum),
      locked_balance = GREATEST(0, COALESCE(locked_balance,0) - r.principal_amount - profit_sum),
      withdrawable_balance = COALESCE(withdrawable_balance,0) + r.principal_amount + profit_sum,
      balance = COALESCE(balance,0) + r.principal_amount + profit_sum
    WHERE id = r.user_id;
    INSERT INTO public.notifications (recipient_id, recipient_type, category, event_type, title, message, related_id, related_type)
    VALUES (r.user_id, 'USER', 'INVESTMENT', 'LOCK_RELEASED', 'Funds Unlocked!',
            'Your locked deposit of $' || r.principal_amount || ' plus $' || profit_sum || ' accrued profit is now available for withdrawal.',
            r.id::text, 'LOCK');
    n := n + 1;
  END LOOP;

  -- Referral commission locks
  FOR r IN SELECT * FROM public.referral_commission_locks
           WHERE status = 'LOCKED' AND unlock_date IS NOT NULL AND unlock_date <= today_d FOR UPDATE LOOP
    UPDATE public.referral_commission_locks SET status = 'RELEASED', released_at = now() WHERE id = r.id;
    UPDATE public.profiles SET
      locked_referral_commission = GREATEST(0, COALESCE(locked_referral_commission,0) - r.commission_amount),
      locked_balance = GREATEST(0, COALESCE(locked_balance,0) - r.commission_amount),
      withdrawable_balance = COALESCE(withdrawable_balance,0) + r.commission_amount,
      balance = COALESCE(balance,0) + r.commission_amount
    WHERE id = r.referrer_id;
    INSERT INTO public.notifications (recipient_id, recipient_type, category, event_type, title, message, related_id, related_type)
    VALUES (r.referrer_id, 'USER', 'REFERRAL', 'REFERRAL_UNLOCKED', 'Referral Commission Unlocked!',
            'Your referral commission of $' || r.commission_amount || ' is now available for withdrawal.',
            r.id::text, 'REFERRAL');
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.release_due_locks() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.release_due_locks() TO authenticated; -- body enforces admin

-- ---------- Fix 2.3 + 2.4: withdrawal guards at the database ----------
-- BEFORE INSERT trigger: enforces the $20 minimum, the available
-- balance, and the fresh dual-OTP gate — no client path can skip it.
CREATE OR REPLACE FUNCTION public.enforce_withdrawal_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE min_w numeric := 20; prof record;
BEGIN
  SELECT COALESCE(min_withdrawal, 20) INTO min_w FROM public.system_settings WHERE id = 'global_config';
  IF NEW.amount < COALESCE(min_w, 20) THEN
    RAISE EXCEPTION 'Minimum withdrawal is $%', COALESCE(min_w, 20);
  END IF;
  SELECT * INTO prof FROM public.profiles WHERE id = NEW.user_id;
  IF prof.id IS NULL THEN RAISE EXCEPTION 'User profile not found'; END IF;
  IF prof.status <> 'Active' THEN RAISE EXCEPTION 'Account is not active'; END IF;
  IF NEW.amount > COALESCE(prof.withdrawable_balance, 0) THEN
    RAISE EXCEPTION 'Amount exceeds your available (unlocked) balance';
  END IF;
  IF prof.withdrawal_otp_verified_at IS NULL
     OR prof.withdrawal_otp_verified_at < now() - interval '5 minutes' THEN
    RAISE EXCEPTION 'Withdrawal requires fresh email AND phone OTP verification';
  END IF;
  -- Consume the gate so one verification cannot create two withdrawals.
  UPDATE public.profiles SET withdrawal_otp_verified_at = NULL WHERE id = NEW.user_id;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_enforce_withdrawal_rules ON public.withdrawals;
CREATE TRIGGER trg_enforce_withdrawal_rules
  BEFORE INSERT ON public.withdrawals
  FOR EACH ROW EXECUTE FUNCTION public.enforce_withdrawal_rules();

-- Fix R5.2: withdrawals must be able to reach PAID.
DO $$
DECLARE cname text;
BEGIN
  SELECT conname INTO cname FROM pg_constraint
  WHERE conrelid = 'public.withdrawals'::regclass AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%status%';
  IF cname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.withdrawals DROP CONSTRAINT %I', cname);
  END IF;
  ALTER TABLE public.withdrawals
    ADD CONSTRAINT withdrawals_status_check
    CHECK (status IN ('Pending','Approved','Rejected','Paid'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.admin_mark_withdrawal_paid(target_withdrawal_id bigint, payout_ref text default null)
RETURNS public.withdrawals LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w public.withdrawals;
BEGIN
  IF NOT (SELECT private.is_admin()) THEN RAISE EXCEPTION 'Only an administrator can mark a withdrawal as paid'; END IF;
  UPDATE public.withdrawals
  SET status = 'Paid', payout_reference = COALESCE(payout_ref, payout_reference),
      closed_at = now(), closed_by = auth.uid(), updated_at = now()
  WHERE id = target_withdrawal_id AND status = 'Approved'
  RETURNING * INTO w;
  IF w.id IS NULL THEN RAISE EXCEPTION 'Withdrawal not found or not in Approved state'; END IF;
  INSERT INTO public.notifications (recipient_id, recipient_type, category, event_type, title, message, related_id, related_type)
  VALUES (w.user_id, 'USER', 'WITHDRAWAL', 'WITHDRAWAL_PAID', 'Withdrawal Paid!',
          'Your withdrawal of $' || w.amount || ' has been paid.', w.id::text, 'WITHDRAWAL');
  RETURN w;
END $$;
REVOKE ALL ON FUNCTION public.admin_mark_withdrawal_paid(bigint, text) FROM public, anon;

-- ---------- Scheduling: Dhaka midnight (18:05 UTC), profit + unlocks ----------
DO $$
DECLARE j record;
BEGIN
  FOR j IN SELECT jobname FROM cron.job WHERE jobname ILIKE '%profit%' OR jobname ILIKE '%sr-%' LOOP
    PERFORM cron.unschedule(j.jobname);
  END LOOP;
  PERFORM cron.schedule('sr-daily-engine-dhaka', '5 18 * * *',
    'select public.admin_credit_daily_profits(); select public.release_due_locks();');
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron scheduling skipped: %', SQLERRM;
END $$;
