-- Lock & Release correctness fixes (2026-12-02, requested by Noman):
-- 1. The stored lock config told a different story from the engine:
--    lock_weekend_days said [0,6] (Sun/Sat, JS convention) and the
--    timezone said UTC, while is_working_day() actually uses the
--    Bangladesh weekend (Fri/Sat, dow 5/6) and Asia/Dhaka. Store the
--    truth. lock_policy_enabled was false in the DB although automatic
--    release has always run — set it true so the stored value matches
--    the behaviour the admin sees.
update public.system_settings
set lock_policy_enabled = true,
    lock_weekend_days = '[5, 6]'::jsonb,
    lock_timezone = 'Asia/Dhaka'
where id = 'global_config';

-- 2. release_due_locks(): honour lock_policy_enabled. When the admin
--    turns "Automatic Working-Day Maturity Enforcement" OFF in Lock &
--    Release Management, due locks stay locked until released manually.
--    (Body otherwise identical to the previous definition.)
CREATE OR REPLACE FUNCTION public.release_due_locks()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE today_d date := (now() AT TIME ZONE 'Asia/Dhaka')::date; n int := 0; r record; profit_sum numeric;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT (SELECT private.is_admin()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF NOT COALESCE((SELECT lock_policy_enabled FROM public.system_settings WHERE id = 'global_config'), true) THEN
    RETURN 0;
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
END $function$;

-- 3. admin_create_manual_lock(): record the lock's start date (Dhaka)
--    and approval time — without a start date the panel cannot show
--    working-day progress and the row looked half-created. The unlock
--    date is computed from that same start date.
CREATE OR REPLACE FUNCTION public.admin_create_manual_lock(target_user_id text, target_lock_type text, target_amount numeric, target_days integer, target_reason text)
 RETURNS user_withdrawal_locks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare created_lock public.user_withdrawal_locks; start_d date := (now() at time zone 'Asia/Dhaka')::date;
begin
  if not (select private.is_admin()) then raise exception 'Only an administrator can create a lock'; end if;
  if target_amount <= 0 or target_days < 0 or length(trim(coalesce(target_reason,''))) < 3 then raise exception 'Amount, days and reason are required'; end if;
  insert into public.user_withdrawal_locks (user_id, lock_type, principal_amount, lock_days, unlock_date, status, hold_reason, lock_start_date, approved_at)
  values (target_user_id, target_lock_type, target_amount, target_days, public.add_working_days(start_d, target_days), 'MANUAL_HOLD', trim(target_reason), start_d, now())
  returning * into created_lock;
  insert into public.admin_audit_logs (admin_email, action_type, details)
  select coalesce(u.email,'admin'), 'CREATE_MANUAL_LOCK', jsonb_build_object('user_id',target_user_id,'lock_id',created_lock.id,'amount',target_amount,'reason',target_reason)::text
  from auth.users u where u.id = auth.uid();
  return created_lock;
end;
$function$;

-- 4. admin_release_lock(): releasing an ACTIVE/ELIGIBLE deposit lock
--    from the panel previously flipped only the lock row's status —
--    the money stayed locked in the profile counters forever. Now it
--    frees the funds exactly like the nightly auto-release (principal
--    + this lock's unreleased profit become withdrawable, the
--    investment completes, a ledger row and a user notification are
--    written). Record-only holds (MANUAL_HOLD / RISK_HOLD) never moved
--    money in, so they still just flip status.
CREATE OR REPLACE FUNCTION public.admin_release_lock(target_lock_id bigint, release_reason text)
 RETURNS user_withdrawal_locks
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  released_lock public.user_withdrawal_locks;
  lock_row public.user_withdrawal_locks;
  profit_sum numeric := 0;
begin
  if not (select private.is_admin()) then raise exception 'Only an administrator can release a lock'; end if;
  if length(trim(coalesce(release_reason,''))) < 3 then raise exception 'A release reason is required'; end if;

  select * into lock_row from public.user_withdrawal_locks
  where id = target_lock_id and status in ('ACTIVE','ELIGIBLE','MANUAL_HOLD','RISK_HOLD') for update;
  if lock_row.id is null then raise exception 'Lock not found or already released'; end if;

  if lock_row.status in ('ACTIVE','ELIGIBLE') then
    select coalesce(sum(d.daily_profit_amount), 0) into profit_sum
      from public.daily_profit_logs d
      join public.active_investments ai on ai.id = d.investment_id
      where ai.user_id = lock_row.user_id and d.released = false
        and ai.start_date::date <= lock_row.lock_start_date;
    update public.daily_profit_logs set released = true
      where user_id = lock_row.user_id and released = false
        and investment_id in (select id from public.active_investments where user_id = lock_row.user_id and start_date::date <= lock_row.lock_start_date);
    update public.active_investments set status = 'Completed'
      where user_id = lock_row.user_id and status = 'Active'
        and start_date::date = lock_row.lock_start_date and invested_amount = lock_row.principal_amount;
    update public.profiles set
      locked_deposit = greatest(0, coalesce(locked_deposit, 0) - lock_row.principal_amount),
      active_capital = greatest(0, coalesce(active_capital, 0) - lock_row.principal_amount),
      active_investment = greatest(0, coalesce(active_investment, 0) - lock_row.principal_amount),
      locked_profit = greatest(0, coalesce(locked_profit, 0) - profit_sum),
      locked_balance = greatest(0, coalesce(locked_balance, 0) - lock_row.principal_amount - profit_sum),
      withdrawable_balance = coalesce(withdrawable_balance, 0) + lock_row.principal_amount + profit_sum,
      balance = coalesce(balance, 0) + lock_row.principal_amount + profit_sum
    where id = lock_row.user_id;
    insert into public.financial_ledger (user_id, event_type, amount, currency, reference_id, reason, created_by)
    values (lock_row.user_id, 'LOCK_RELEASED', coalesce(lock_row.principal_amount, 0) + profit_sum, 'USD', lock_row.id::text, 'Lock released early by admin: ' || trim(release_reason), auth.uid());
    insert into public.notifications (recipient_id, recipient_type, category, event_type, title, message, related_id, related_type)
    values (lock_row.user_id, 'USER', 'INVESTMENT', 'LOCK_RELEASED', 'Funds Unlocked!',
            'Your locked deposit of $' || lock_row.principal_amount || ' plus $' || profit_sum || ' accrued profit is now available for withdrawal.',
            lock_row.id::text, 'LOCK');
  end if;

  update public.user_withdrawal_locks set status = 'RELEASED', released_at = now(), hold_reason = trim(release_reason), updated_at = now()
  where id = target_lock_id returning * into released_lock;

  insert into public.admin_audit_logs (admin_email, action_type, details)
  select coalesce(u.email,'admin'), 'RELEASE_LOCK', jsonb_build_object('lock_id',target_lock_id,'user_id',released_lock.user_id,'reason',release_reason)::text
  from auth.users u where u.id = auth.uid();
  return released_lock;
end;
$function$;

-- 5. Nightly job: also refresh the working-day counters/ELIGIBLE flags
--    so the stored progress matches the calendar every day.
select cron.alter_job(job_id := 2, command := 'select public.refresh_working_day_lock_counters(); select public.admin_credit_daily_profits(); select public.release_due_locks();');
