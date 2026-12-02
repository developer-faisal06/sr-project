-- Admin-controlled login session duration (days). The client keeps the
-- Supabase session alive (auto-refresh + localStorage persistence) until
-- this many days have passed since sign-in, or the browser data is cleared.
alter table system_settings
  add column if not exists session_duration_days integer not null default 30;
