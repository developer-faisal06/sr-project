-- Admin alert on new registrations: whenever a profile row is created
-- (signup or admin-created account), drop one notification addressed
-- to recipient 'ADMIN' so it shows in the admin bell and the admin
-- Notifications tab — the mirror of how admin actions notify users.
-- SECURITY DEFINER so it works from the auth signup trigger context;
-- failures are swallowed so a notification problem can never break a
-- registration.
create or replace function private.notify_admin_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  begin
    insert into public.notifications (
      recipient_id, recipient_type, category, event_type, title, message,
      related_id, related_type, is_read, is_seen, created_at
    ) values (
      'ADMIN', 'ADMIN', 'ACCOUNT', 'NEW_USER_REGISTERED',
      'New User Registered',
      'New account created: ' || coalesce(nullif(new.name, ''), new.id) || ' (' || new.id || ')' ||
        case when coalesce(new.email, '') <> '' then ' — ' || new.email else '' end,
      new.id, 'ACCOUNT', false, false, now()
    );
  exception when others then
    -- Never let an alert failure break account creation.
    null;
  end;
  return new;
end;
$$;

drop trigger if exists trg_notify_admin_new_user on public.profiles;
create trigger trg_notify_admin_new_user
  after insert on public.profiles
  for each row execute function private.notify_admin_new_user();
