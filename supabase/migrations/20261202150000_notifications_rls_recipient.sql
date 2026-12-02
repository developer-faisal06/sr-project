-- Notifications were invisible to regular users: the only SELECT
-- policy keyed on user_id, but every inserter (DB money functions,
-- holiday RPC, admin broadcasts) addresses rows by recipient_id /
-- recipient_type and leaves user_id NULL — so a signed-in user
-- could select ZERO rows (verified live with a real user session).
-- Align the policies with the app's actual addressing:
--   read:  own rows (recipient_id = my profile) + broadcasts
--          (recipient_type 'ALL') + admins everything.
--   write: own rows + admins only. Broadcast rows are never updated
--          by users (their read state is kept per-user on the
--          client), so one user cannot clear another's badge.
drop policy if exists "Users view own notifications" on public.notifications;
create policy "Users view own notifications" on public.notifications
  for select to authenticated
  using (
    recipient_id = private.current_profile_id()
    or recipient_type = 'ALL'
    or private.is_admin()
  );

drop policy if exists "Users update own notifications" on public.notifications;
create policy "Users update own notifications" on public.notifications
  for update to authenticated
  using (recipient_id = private.current_profile_id() or private.is_admin())
  with check (recipient_id = private.current_profile_id() or private.is_admin());
