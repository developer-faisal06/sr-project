-- Maintenance mode window: the admin sets a message and a duration
-- (hours) from the Notice Bar tab; the user dashboard shows a
-- non-dismissible popup with the message, the current date and the
-- scheduled end / remaining time until the admin turns the mode off.
alter table public.system_settings
  add column if not exists maintenance_duration_hours integer,
  add column if not exists maintenance_ends_at timestamptz;
