-- Session history for the Logged Out Users list + GPS area name.
-- Logout no longer deletes the row: it stamps ended_at, so the admin
-- can see who logged out and when. gps_area holds the reverse-geocoded
-- locality for granted GPS fixes (shown next to the coordinates).
alter table public.user_sessions add column if not exists ended_at timestamptz;
alter table public.user_sessions add column if not exists gps_area text;
create index if not exists user_sessions_ended_idx on public.user_sessions (ended_at desc);
