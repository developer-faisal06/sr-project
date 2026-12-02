-- Email-specific logo + lock-release email queueing.
-- 1) system_settings.email_logo_url: a separate logo used ONLY in
--    emails (falls back to site_logo_url when empty). Grants per the
--    standing rule for new non-secret columns.
-- 2) release_due_locks / admin_release_lock now also queue a
--    LOCK_RELEASED email (dispatched by /api/cron/email-queue through
--    the normal template mailer). The queue insert is exception-
--    isolated so email can never break a money release.
alter table public.system_settings
  add column if not exists email_logo_url text not null default '';

grant select (email_logo_url) on public.system_settings to anon, authenticated;
grant insert (email_logo_url) on public.system_settings to authenticated;
grant update (email_logo_url) on public.system_settings to authenticated;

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

    BEGIN
      INSERT INTO public.email_queue (event_type, recipient_email, recipient_name, payload)
      SELECT 'LOCK_RELEASED', p.email, p.name,
             jsonb_build_object('amount', r.principal_amount + profit_sum, 'currency', 'USD', 'principal', r.principal_amount, 'profit', profit_sum)
      FROM public.profiles p WHERE p.id = r.user_id AND p.email IS NOT NULL;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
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

    insert into public.email_queue (event_type, recipient_email, recipient_name, payload)
    select 'LOCK_RELEASED', p.email, p.name,
           jsonb_build_object('amount', coalesce(lock_row.principal_amount, 0) + profit_sum, 'currency', 'USD', 'principal', lock_row.principal_amount, 'profit', profit_sum)
    from public.profiles p where p.id = lock_row.user_id and p.email is not null;
  end if;

  update public.user_withdrawal_locks set status = 'RELEASED', released_at = now(), hold_reason = trim(release_reason), updated_at = now()
  where id = target_lock_id returning * into released_lock;

  insert into public.admin_audit_logs (admin_email, action_type, details)
  select coalesce(u.email,'admin'), 'RELEASE_LOCK', jsonb_build_object('lock_id',target_lock_id,'user_id',released_lock.user_id,'reason',release_reason)::text
  from auth.users u where u.id = auth.uid();
  return released_lock;
end;
$function$
