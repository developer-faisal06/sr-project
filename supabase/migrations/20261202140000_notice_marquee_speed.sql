-- Notice Bar marquee speed control (seconds per full pass; 0 = auto
-- by text length). Admin-controlled from the Notice tab, stored in
-- the database, applied in real time. Grants follow the standing
-- rule for new non-secret system_settings columns.
alter table public.system_settings
  add column if not exists notice_marquee_speed integer not null default 0;

grant select (notice_marquee_speed) on public.system_settings to anon, authenticated;
grant insert (notice_marquee_speed) on public.system_settings to authenticated;
grant update (notice_marquee_speed) on public.system_settings to authenticated;
