-- Instant Web Push dispatch: a trigger on public.notifications fires
-- pg_net http_post to the app's /api/cron/push-dispatch endpoint the
-- moment a notification row is inserted — 24/7, with NO browser or
-- logged-in client needing to be online. Previously dispatch only ran
-- opportunistically (a client happened to be online) plus a daily
-- Vercel Cron backstop; those remain as backstops and the pushed_at
-- claim-before-send watermark still prevents any double-send.
--
-- Auth: the endpoint accepts a shared secret. The secret VALUE is
-- never stored in this repo or in any table in a public schema — it
-- lives in Supabase Vault (name 'push_dispatch_secret', set out-of-band
-- via live SQL) and as the Vercel env var PUSH_DISPATCH_SECRET. This
-- function reads it from vault.decrypted_secrets at call time.
-- If the secret is absent the trigger quietly no-ops (the backstops
-- still deliver), and ANY error is swallowed so a push problem can
-- never block or fail a notification insert.

create extension if not exists pg_net;

create or replace function private.dispatch_push_for_notification()
returns trigger
language plpgsql
security definer
set search_path = public, private, net, vault
as $$
declare
  v_secret text;
begin
  begin
    select decrypted_secret into v_secret
    from vault.decrypted_secrets
    where name = 'push_dispatch_secret'
    limit 1;
    if v_secret is null or length(v_secret) = 0 then
      return new;
    end if;
    perform net.http_post(
      url := 'https://srinvestmu.vercel.app/api/cron/push-dispatch',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_secret
      ),
      body := jsonb_build_object('notification_id', new.id)
    );
  exception when others then
    -- Push is best-effort; never break the notification insert.
    null;
  end;
  return new;
end;
$$;

drop trigger if exists notifications_push_dispatch on public.notifications;
create trigger notifications_push_dispatch
  after insert on public.notifications
  for each row
  execute function private.dispatch_push_for_notification();
