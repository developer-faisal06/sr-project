-- Logged-in device tracking: one row per live auth session. The client
-- registers its session at login (device/browser info, IP-based
-- approximate location, and GPS coordinates when the user grants the
-- browser location permission after the in-app security prompt), then
-- heartbeats last_seen_at while signed in. The admin "Logged In
-- Devices" tab reads these rows live. Admin can set force_logout to
-- make that device sign itself out on its next heartbeat/realtime ping.
create table if not exists public.user_sessions (
  id bigint generated always as identity primary key,
  session_id text not null unique,
  user_id text not null,
  user_email text,
  user_name text,
  device_label text,
  browser text,
  os text,
  device_type text,
  user_agent text,
  ip_address text,
  ip_city text,
  ip_country text,
  ip_lat double precision,
  ip_lng double precision,
  gps_lat double precision,
  gps_lng double precision,
  gps_accuracy double precision,
  gps_status text not null default 'pending',
  force_logout boolean not null default false,
  login_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists user_sessions_last_seen_idx on public.user_sessions (last_seen_at desc);
create index if not exists user_sessions_user_idx on public.user_sessions (user_id);

alter table public.user_sessions enable row level security;

drop policy if exists "sessions select own or admin" on public.user_sessions;
create policy "sessions select own or admin" on public.user_sessions
  for select to authenticated
  using (user_id = private.current_profile_id() or private.is_admin());

drop policy if exists "sessions insert own" on public.user_sessions;
create policy "sessions insert own" on public.user_sessions
  for insert to authenticated
  with check (user_id = private.current_profile_id() or private.is_admin());

drop policy if exists "sessions update own or admin" on public.user_sessions;
create policy "sessions update own or admin" on public.user_sessions
  for update to authenticated
  using (user_id = private.current_profile_id() or private.is_admin())
  with check (user_id = private.current_profile_id() or private.is_admin());

drop policy if exists "sessions delete own or admin" on public.user_sessions;
create policy "sessions delete own or admin" on public.user_sessions
  for delete to authenticated
  using (user_id = private.current_profile_id() or private.is_admin());

-- Live updates for the admin tab and for force-logout delivery.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_sessions'
  ) then
    alter publication supabase_realtime add table public.user_sessions;
  end if;
end $$;
