-- Fix get_withdrawal_eligibility: its body opened with DDL (ALTER
-- TABLE / CREATE POLICY) inside a STABLE function, so EVERY call
-- failed with 0A000 'ALTER TABLE is not allowed in a non-volatile
-- function' and the user Withdrawal tab could never load eligibility
-- (it always showed $0 locked / 'No active lock'). The function is
-- recreated identical minus the DDL prelude; the policy setup moves
-- into this migration where DDL belongs.

-- The policies the function used to (try to) create on every call now
-- live here, executed once as proper DDL.
alter table public.withdrawals enable row level security;
drop policy if exists "Users can view own withdrawals" on public.withdrawals;
create policy "Users can view own withdrawals" on public.withdrawals
  for select to authenticated using (user_id = (select id from public.profiles where auth_user_id = auth.uid()));
drop policy if exists "Admins can view all withdrawals" on public.withdrawals;
create policy "Admins can view all withdrawals" on public.withdrawals
  for select to authenticated using ((select private.is_admin()));
drop policy if exists "Users can view own ledger" on public.financial_ledger;
create policy "Users can view own ledger" on public.financial_ledger
  for select to authenticated using (user_id = (select id from public.profiles where auth_user_id = auth.uid()));
drop policy if exists "Admins can view all ledger" on public.financial_ledger;
create policy "Admins can view all ledger" on public.financial_ledger
  for select to authenticated using ((select private.is_admin()));

CREATE OR REPLACE FUNCTION public.get_withdrawal_eligibility(target_user_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare result jsonb; first_lock record; referral_total numeric;
begin
if not exists (select 1 from public.profiles p where p.id = target_user_id and p.auth_user_id = auth.uid()) and not (select private.is_admin()) then
    raise exception 'Not authorized to view this user eligibility';
  end if;
  select * into first_lock from public.user_withdrawal_locks
    where user_id = target_user_id and lock_type = 'FIRST_DEPOSIT' and status in ('ACTIVE','ELIGIBLE','MANUAL_HOLD','RISK_HOLD')
    order by created_at asc limit 1;
  select coalesce(sum(commission_amount),0) into referral_total from public.referral_commission_locks
    where referrer_id = target_user_id and status in ('PENDING','LOCKED');
  result := jsonb_build_object(
    'user_id', target_user_id,
    'deposit_lock_until', first_lock.unlock_date,
    'deposit_lock_active', first_lock.id is not null and (first_lock.unlock_date is null or current_date < first_lock.unlock_date),
    'locked_deposit', coalesce(first_lock.principal_amount,0),
    'locked_profit', coalesce(first_lock.profit_amount,0),
    'locked_referral_commission', referral_total,
    'referral_lock_active', referral_total > 0,
    'working_days_completed', coalesce(first_lock.working_days_completed,0),
    'working_days_required', coalesce(first_lock.lock_days,30)
  );
  return result;
end;
$function$
;
