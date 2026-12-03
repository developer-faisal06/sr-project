-- Web Push subscriptions (2026-12-03): browser push notifications via
-- the native Web Push protocol (VAPID), sent by the Next.js server
-- with the `web-push` library — no third-party push service, no cost.
--
-- One row per browser/device subscription. user_id is the SR profile
-- id (profiles.id, the same id notifications.recipient_id uses).
-- RLS: a signed-in user manages ONLY their own rows; the service role
-- (server dispatch route) reads all and cleans up dead endpoints.
create table if not exists public.push_subscriptions (
  id bigserial primary key,
  user_id text not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "SR users manage own push subscriptions" on public.push_subscriptions;
create policy "SR users manage own push subscriptions" on public.push_subscriptions
  for all to authenticated
  using (user_id = private.current_profile_id() or private.is_admin())
  with check (user_id = private.current_profile_id() or private.is_admin());

-- Watermark so the push dispatcher never sends the same in-app
-- notification twice. NULL = not pushed yet.
alter table public.notifications add column if not exists pushed_at timestamptz;
create index if not exists notifications_unpushed_idx
  on public.notifications(created_at) where pushed_at is null;
