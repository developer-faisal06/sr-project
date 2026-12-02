-- Display name, per-user email preferences, phone-verification toggle,
-- and the holiday notice segment for the notice bar.
-- 1) profiles.display_name: shown in the dashboard header above the ID.
--    profiles.email_preferences: per-user email category opt-ins
--    (jsonb, missing key = allowed).
-- 2) system_settings.require_phone_verification: admin toggle that,
--    together with require_email_verification, drives the signup OTP
--    steps. system_settings.holiday_notice: appended to the notice
--    bar text when the admin saves day-offs in Lock & Release.
--    Grants follow the standing rule for new non-secret columns.
-- 3) update_my_profile gains new_country (the client already passes
--    it — the old signature silently rejected it), new_display_name
--    and new_email_preferences.

alter table public.profiles
  add column if not exists display_name text not null default '',
  add column if not exists email_preferences jsonb not null default '{}'::jsonb;

alter table public.system_settings
  add column if not exists require_phone_verification boolean not null default false,
  add column if not exists holiday_notice text not null default '';

grant select (require_phone_verification, holiday_notice)
  on public.system_settings to anon, authenticated;
grant insert (require_phone_verification, holiday_notice)
  on public.system_settings to authenticated;
grant update (require_phone_verification, holiday_notice)
  on public.system_settings to authenticated;

create or replace function public.update_my_profile(
  new_name text default null,
  new_phone text default null,
  new_country text default null,
  new_avatar_url text default null,
  new_timezone text default null,
  new_language text default null,
  new_currency text default null,
  new_notification_preferences jsonb default null,
  new_dashboard_preferences jsonb default null,
  new_display_name text default null,
  new_email_preferences jsonb default null
)
returns public.profiles
language plpgsql
set search_path to 'public', 'private', 'pg_catalog'
as $function$
declare
  updated_profile public.profiles;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;

  update public.profiles
  set
    name = coalesce(nullif(trim(new_name), ''), name),
    display_name = coalesce(new_display_name, display_name),
    phone = coalesce(new_phone, phone),
    country = coalesce(new_country, country),
    avatar_url = coalesce(new_avatar_url, avatar_url),
    timezone = coalesce(nullif(trim(new_timezone), ''), timezone),
    language = coalesce(nullif(trim(new_language), ''), language),
    currency = coalesce(nullif(trim(new_currency), ''), currency),
    notification_preferences = coalesce(new_notification_preferences, notification_preferences),
    email_preferences = coalesce(new_email_preferences, email_preferences),
    dashboard_preferences = coalesce(new_dashboard_preferences, dashboard_preferences),
    updated_at = now()
  where auth_user_id = (select auth.uid())
  returning * into updated_profile;

  if updated_profile.id is null then
    raise exception 'Profile not found for authenticated user';
  end if;

  return updated_profile;
end;
$function$;
