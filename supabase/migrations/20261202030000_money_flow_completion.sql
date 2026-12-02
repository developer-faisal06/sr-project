-- ============================================================
-- SR Investment: Money-flow completion (2026-12-02)
-- Fixes proven live defects:
--  * admin_credit_daily_profits crashed daily (PL/pgSQL var bug)
--    and used a flat cron-passed rate — now per-investment plan %
--    snapshotted at approval, read from investment_plans (admin
--    editable in Plan Manager), credited on working days only,
--    idempotent per investment per day.
--  * admin_approve_investment_order live version never updated
--    profile totals, never created active_investments rows and
--    never paid referral commissions — now one server-side path.
--  * Referral signup chain was broken (referrer resolved by
--    email only, referred id stored as auth UUID, referral_network
--    never populated) — now resolved by profile id OR email and
--    recorded against the SR profile id.
--  * DB-driven email events (daily profit, referral commission)
--    are queued in email_queue for the mailer to dispatch.
-- ============================================================

-- ---------- Schema additions ----------
ALTER TABLE public.investment_orders ADD COLUMN IF NOT EXISTS roi_percent numeric;
ALTER TABLE public.active_investments ADD COLUMN IF NOT EXISTS roi_percent numeric;
ALTER TABLE public.daily_profit_logs ADD COLUMN IF NOT EXISTS investment_id bigint;
ALTER TABLE public.daily_profit_logs ADD COLUMN IF NOT EXISTS profit_date date;
ALTER TABLE public.daily_profit_logs ADD COLUMN IF NOT EXISTS released boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS daily_profit_logs_investment_date_uniq
  ON public.daily_profit_logs (investment_id, profit_date) WHERE investment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.email_queue (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_type text NOT NULL,
  recipient_email text NOT NULL,
  recipient_name text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
ALTER TABLE public.email_queue ENABLE ROW LEVEL SECURITY;
-- No anon/authenticated policies: only the service role (server routes) reads/writes it.

-- ---------- Plan % — dynamic from investment_plans (Plan Manager editable) ----------
CREATE OR REPLACE FUNCTION public.plan_roi_percent(p_plan_id text, p_amount numeric)
RETURNS numeric LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE roi_text text; parsed numeric;
BEGIN
  IF lower(coalesce(p_plan_id, '')) = 'custom' THEN
    -- Custom plan interpolates linearly 6% ($200) .. 12% ($100,000).
    RETURN round((6 + 6 * LEAST(1, GREATEST(0, (COALESCE(p_amount, 200) - 200) / 99800.0)))::numeric, 4);
  END IF;
  SELECT roi INTO roi_text FROM public.investment_plans WHERE id = p_plan_id;
  IF roi_text IS NOT NULL THEN
    parsed := (regexp_match(roi_text, '([0-9]+(\.[0-9]+)?)'))[1]::numeric;
    IF parsed IS NOT NULL AND parsed > 0 AND parsed <= 100 THEN RETURN parsed; END IF;
  END IF;
  RETURN 8;
END $$;

-- ---------- Upline walk: referral_network edges first, locks as fallback ----------
CREATE OR REPLACE FUNCTION public.upline_at_level(p_user_id text, p_level int)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE cur text := p_user_id; nxt text; i int;
BEGIN
  FOR i IN 1..p_level LOOP
    SELECT referrer_id INTO nxt FROM public.referral_network
      WHERE referred_id = cur ORDER BY created_at ASC LIMIT 1;
    IF nxt IS NULL THEN
      SELECT referrer_id INTO nxt FROM public.referral_commission_locks
        WHERE referred_user_id = cur ORDER BY created_at ASC LIMIT 1;
    END IF;
    IF nxt IS NULL OR nxt = cur THEN RETURN NULL; END IF;
    cur := nxt;
  END LOOP;
  RETURN cur;
END $$;
REVOKE ALL ON FUNCTION public.upline_at_level(text, int) FROM public;

-- ---------- Signup referral chain (trigger body) ----------
CREATE OR REPLACE FUNCTION public.create_referral_commission_lock_on_signup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  ref_raw text := NEW.raw_user_meta_data ->> 'referred_by';
  referrer text;
  new_profile_id text;
BEGIN
  BEGIN
    IF ref_raw IS NULL OR trim(ref_raw) = '' THEN RETURN NEW; END IF;
    SELECT id INTO new_profile_id FROM public.profiles WHERE auth_user_id = NEW.id;
    IF new_profile_id IS NULL THEN
      -- Same deterministic id handle_new_auth_user() assigns.
      new_profile_id := 'SR' || upper(substr(replace(NEW.id::text, '-', ''), 1, 10));
    END IF;
    SELECT id INTO referrer FROM public.profiles
      WHERE id = ref_raw OR lower(email) = lower(ref_raw) LIMIT 1;
    IF referrer IS NULL OR referrer = new_profile_id THEN RETURN NEW; END IF;

    INSERT INTO public.referral_network (referrer_id, referred_id, level, commission_earned)
    SELECT referrer, new_profile_id, 1, 0
    WHERE NOT EXISTS (
      SELECT 1 FROM public.referral_network
      WHERE referrer_id = referrer AND referred_id = new_profile_id AND level = 1
    );

    UPDATE public.profiles
      SET total_referrals = COALESCE(total_referrals, 0) + 1,
          team_members = COALESCE(team_members, 0) + 1
      WHERE id = referrer;
  EXCEPTION WHEN others THEN
    RAISE NOTICE 'referral signup chain skipped: %', SQLERRM;
  END;
  RETURN NEW;
END $$;

-- ---------- ONE approval path: totals, investment, lock, ledger, referral ----------
CREATE OR REPLACE FUNCTION public.admin_approve_investment_order(target_order_id BIGINT, review_note TEXT DEFAULT NULL)
RETURNS public.investment_orders
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  approved_order public.investment_orders;
  lock_days INTEGER := 30;
  ref_lock_days INTEGER := 30;
  approval_date date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  roi_pct numeric;
  inv_id bigint;
  lvl int;
  up_id text;
  up_email text;
  up_name text;
  pct numeric;
  comm numeric;
  unlock_d date;
  ref_unlock_d date;
  is_first_approval boolean;
BEGIN
  IF NOT (SELECT private.is_admin()) THEN
    RAISE EXCEPTION 'Only an administrator can approve an investment order';
  END IF;

  SELECT * INTO approved_order FROM public.investment_orders WHERE id = target_order_id FOR UPDATE;
  IF approved_order.id IS NULL THEN RAISE EXCEPTION 'Investment order not found'; END IF;
  IF approved_order.status NOT IN ('Pending', 'UNDER_REVIEW') THEN
    RAISE EXCEPTION 'Investment order already processed';
  END IF;

  SELECT COALESCE(deposit_lock_working_days, 30), COALESCE(referral_lock_working_days, 30)
    INTO lock_days, ref_lock_days
    FROM public.system_settings WHERE id = 'global_config';
  roi_pct := public.plan_roi_percent(approved_order.plan_id, approved_order.amount);
  unlock_d := public.add_working_days(approval_date, COALESCE(lock_days, 30));
  ref_unlock_d := public.add_working_days(approval_date, COALESCE(ref_lock_days, 30));
  is_first_approval := NOT EXISTS (
    SELECT 1 FROM public.investment_orders
    WHERE user_id = approved_order.user_id AND status = 'Approved' AND id <> target_order_id
  );

  UPDATE public.investment_orders
  SET status = 'Approved', approved_at = now(),
      admin_note = NULLIF(TRIM(COALESCE(review_note, '')), ''),
      roi_percent = roi_pct
  WHERE id = target_order_id
  RETURNING * INTO approved_order;

  -- Active investment row with the plan-% snapshot.
  INSERT INTO public.active_investments (user_id, plan_id, invested_amount, monthly_roi, roi_percent, status, start_date, expiry_date)
  VALUES (approved_order.user_id, approved_order.plan_id, approved_order.amount, roi_pct::text || '%', roi_pct, 'Active', now(), (unlock_d::timestamptz))
  RETURNING id INTO inv_id;

  -- Profile totals — incremented HERE and nowhere else.
  UPDATE public.profiles SET
    total_deposited = COALESCE(total_deposited, 0) + approved_order.amount,
    invested = COALESCE(invested, 0) + approved_order.amount,
    active_capital = COALESCE(active_capital, 0) + approved_order.amount,
    active_investment = COALESCE(active_investment, 0) + approved_order.amount,
    locked_deposit = COALESCE(locked_deposit, 0) + approved_order.amount,
    locked_balance = COALESCE(locked_balance, 0) + approved_order.amount,
    monthly_profit = COALESCE(monthly_profit, 0) + round(approved_order.amount * roi_pct / 100.0, 2),
    monthly_profit_pct = roi_pct,
    first_deposit_approved_at = COALESCE(first_deposit_approved_at, now()),
    deposit_unlock_at = unlock_d
  WHERE id = approved_order.user_id;

  -- Every approved deposit gets its own working-day lock.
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

  -- Referral commissions: 4 levels, LOCKED, rates from system_settings.
  FOR lvl IN 1..4 LOOP
    up_id := public.upline_at_level(approved_order.user_id, lvl);
    EXIT WHEN up_id IS NULL;
    SELECT CASE lvl WHEN 1 THEN COALESCE(lvl1_commission, 15) WHEN 2 THEN COALESCE(lvl2_commission, 10)
                    WHEN 3 THEN COALESCE(lvl3_commission, 5) ELSE COALESCE(lvl4_commission, 1) END
      INTO pct FROM public.system_settings WHERE id = 'global_config';
    comm := round(approved_order.amount * COALESCE(pct, 0) / 100.0, 2);
    IF comm > 0 THEN
      SELECT email, name INTO up_email, up_name FROM public.profiles WHERE id = up_id;

      INSERT INTO public.referral_commission_locks (referrer_id, referred_user_id, referral_id, commission_amount, lock_days, unlock_date, status, lock_start_date)
      VALUES (up_id, approved_order.user_id, approved_order.id::text, comm, COALESCE(ref_lock_days, 30), ref_unlock_d, 'LOCKED', approval_date);

      UPDATE public.referral_network
        SET commission_earned = COALESCE(commission_earned, 0) + comm
        WHERE referrer_id = up_id AND referred_id = approved_order.user_id AND level = lvl;
      IF NOT FOUND THEN
        INSERT INTO public.referral_network (referrer_id, referred_id, level, commission_earned)
        VALUES (up_id, approved_order.user_id, lvl, comm);
      END IF;

      UPDATE public.profiles SET
        referral_earned = COALESCE(referral_earned, 0) + comm,
        locked_referral_commission = COALESCE(locked_referral_commission, 0) + comm,
        locked_balance = COALESCE(locked_balance, 0) + comm,
        active_referrals = CASE WHEN lvl = 1 AND is_first_approval
                                THEN COALESCE(active_referrals, 0) + 1 ELSE active_referrals END
      WHERE id = up_id;

      INSERT INTO public.financial_ledger (user_id, event_type, amount, currency, reference_id, reason, created_by)
      VALUES (up_id, 'REFERRAL_COMMISSION_LOCKED', comm, COALESCE(approved_order.currency, 'USD'),
              'REF-DEP-' || approved_order.id::text,
              'Level ' || lvl || ' (' || pct || '%) referral reward (locked ' || COALESCE(ref_lock_days, 30) || ' working days)', auth.uid());

      INSERT INTO public.notifications (recipient_id, recipient_type, category, event_type, title, message, related_id, related_type)
      VALUES (up_id, 'USER', 'REFERRAL', 'REFERRAL_COMMISSION', 'Referral Commission Earned!',
              'You earned a Level ' || lvl || ' referral commission of $' || comm || ' (' || pct || '%). It unlocks after ' || COALESCE(ref_lock_days, 30) || ' working days.',
              approved_order.id::text, 'REFERRAL');

      IF up_email IS NOT NULL THEN
        INSERT INTO public.email_queue (event_type, recipient_email, recipient_name, payload)
        VALUES ('REFERRAL_COMMISSION', up_email, up_name,
                jsonb_build_object('amount', comm, 'currency', COALESCE(approved_order.currency, 'USD'),
                                   'level', lvl, 'percent', pct,
                                   'unlock_date', ref_unlock_d::text));
      END IF;
    END IF;
  END LOOP;

  RETURN approved_order;
END $$;

-- ---------- Daily profit: per-investment %, working days, idempotent ----------
CREATE OR REPLACE FUNCTION public.admin_credit_daily_profits(monthly_roi numeric DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r record;
  p_date date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  monthly numeric; base numeric; daily numeric; prior int; credited int := 0; prof record; new_log_id bigint;
BEGIN
  -- Callable by cron/service (no user session) or by an admin only.
  -- monthly_roi is accepted for backward compatibility and IGNORED:
  -- each investment earns its own plan % snapshotted at approval.
  IF auth.uid() IS NOT NULL AND NOT (SELECT private.is_admin()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- Profits accrue on working days only (Fri/Sat weekend + holidays).
  IF NOT public.is_working_day(p_date) THEN
    RETURN 0;
  END IF;

  FOR r IN
    SELECT ai.id AS inv_id, ai.user_id, ai.invested_amount,
           COALESCE(ai.roi_percent, public.plan_roi_percent(ai.plan_id, ai.invested_amount)) AS pct,
           p.name AS user_name, p.email AS user_email
    FROM public.active_investments ai
    JOIN public.profiles p ON p.id = ai.user_id
    WHERE ai.status = 'Active' AND p.status = 'Active' AND ai.invested_amount > 0
  LOOP
    monthly := round(r.invested_amount * r.pct / 100.0, 2);
    base := round(monthly / 30.0, 2);
    SELECT count(*) INTO prior FROM public.daily_profit_logs WHERE investment_id = r.inv_id;
    -- Day 30 of each cycle pays the remainder so 30 credits total exactly capital x %.
    IF (prior % 30) = 29 THEN daily := monthly - 29 * base; ELSE daily := base; END IF;
    IF daily <= 0 THEN CONTINUE; END IF;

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
            'Daily profit (' || r.pct || '% monthly / 30 working days). Total profit so far: $' || COALESCE(prof.total_profit, daily), NULL);

    INSERT INTO public.notifications (recipient_id, recipient_type, category, event_type, title, message, related_id, related_type)
    VALUES (r.user_id, 'USER', 'INVESTMENT', 'DAILY_PROFIT_CREDITED', 'Daily Profit Credited!',
            'Today''s profit: +$' || daily || ' (' || r.pct || '% monthly plan rate). Total profit so far: $' || COALESCE(prof.total_profit, daily) || '.',
            r.inv_id::text, 'INVESTMENT');

    IF r.user_email IS NOT NULL THEN
      INSERT INTO public.email_queue (event_type, recipient_email, recipient_name, payload)
      VALUES ('DAILY_PROFIT', r.user_email, r.user_name,
              jsonb_build_object('amount', daily, 'currency', 'USD', 'percent', r.pct,
                                 'total_profit', COALESCE(prof.total_profit, daily)));
    END IF;
    credited := credited + 1;
  END LOOP;
  RETURN credited;
END $$;
REVOKE ALL ON FUNCTION public.admin_credit_daily_profits(numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_credit_daily_profits(numeric) TO authenticated; -- body enforces admin

-- ---------- Lock release (deposit + referral), scheduled with the profit run ----------
CREATE OR REPLACE FUNCTION public.release_due_locks()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE today_d date := (now() AT TIME ZONE 'Asia/Dhaka')::date; n int := 0; r record; profit_sum numeric;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT (SELECT private.is_admin()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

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
    -- The released deposit's investment stops accruing.
    UPDATE public.active_investments SET status = 'Completed'
      WHERE user_id = r.user_id AND status = 'Active'
        AND start_date::date = r.lock_start_date AND invested_amount = r.principal_amount;
    UPDATE public.profiles SET
      locked_deposit = GREATEST(0, COALESCE(locked_deposit, 0) - r.principal_amount),
      active_capital = GREATEST(0, COALESCE(active_capital, 0) - r.principal_amount),
      active_investment = GREATEST(0, COALESCE(active_investment, 0) - r.principal_amount),
      locked_profit = GREATEST(0, COALESCE(locked_profit, 0) - profit_sum),
      locked_balance = GREATEST(0, COALESCE(locked_balance, 0) - r.principal_amount - profit_sum),
      withdrawable_balance = COALESCE(withdrawable_balance, 0) + r.principal_amount + profit_sum,
      balance = COALESCE(balance, 0) + r.principal_amount + profit_sum
    WHERE id = r.user_id;
    INSERT INTO public.notifications (recipient_id, recipient_type, category, event_type, title, message, related_id, related_type)
    VALUES (r.user_id, 'USER', 'INVESTMENT', 'LOCK_RELEASED', 'Funds Unlocked!',
            'Your locked deposit of $' || r.principal_amount || ' plus $' || profit_sum || ' accrued profit is now available for withdrawal.',
            r.id::text, 'LOCK');
    n := n + 1;
  END LOOP;

  FOR r IN SELECT * FROM public.referral_commission_locks
           WHERE status = 'LOCKED' AND unlock_date IS NOT NULL AND unlock_date <= today_d FOR UPDATE LOOP
    UPDATE public.referral_commission_locks SET status = 'RELEASED', released_at = now() WHERE id = r.id;
    UPDATE public.profiles SET
      locked_referral_commission = GREATEST(0, COALESCE(locked_referral_commission, 0) - r.commission_amount),
      locked_balance = GREATEST(0, COALESCE(locked_balance, 0) - r.commission_amount),
      withdrawable_balance = COALESCE(withdrawable_balance, 0) + r.commission_amount,
      balance = COALESCE(balance, 0) + r.commission_amount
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

-- ---------- Backfill plan-% snapshots on legacy active investments ----------
UPDATE public.active_investments
  SET roi_percent = public.plan_roi_percent(plan_id, invested_amount),
      monthly_roi = public.plan_roi_percent(plan_id, invested_amount)::text || '%'
  WHERE roi_percent IS NULL;

-- ---------- Scheduling: 00:05 Asia/Dhaka = 18:05 UTC, profit + unlocks ----------
DO $$
DECLARE j record;
BEGIN
  FOR j IN SELECT jobid FROM cron.job WHERE command ILIKE '%admin_credit_daily_profits%' LOOP
    PERFORM cron.unschedule(j.jobid);
  END LOOP;
  PERFORM cron.schedule('sr-daily-engine-dhaka', '5 18 * * *',
    'select public.admin_credit_daily_profits(); select public.release_due_locks();');
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron scheduling skipped: %', SQLERRM;
END $$;
