-- Settings saves were failing with 42501 "permission denied for table
-- system_settings" whenever the upsert payload contained one of the four
-- secret columns (email/sms/whatsapp/ai *_secret_name): an
-- INSERT ... ON CONFLICT DO UPDATE that touches a column the role cannot
-- SELECT is rejected outright. The admin's browser legitimately held those
-- values (typed into SystemConfig, or carried in the local settings cache
-- from before the RLS hardening), so every SystemConfig save that included
-- them died, while saves without them worked.
--
-- Fix, database side:
--  1. Secrets are written ONLY through a SECURITY DEFINER RPC that checks
--     private.is_admin() and updates just the secret columns (blank means
--     "keep the current value"). The browser never sends secret columns in
--     the settings upsert again (companion change in updatePlatformSettings).
--  2. Tighten grants to match: anon loses write privileges on the table
--     entirely (RLS already blocked it; this is defence in depth), and
--     authenticated keeps INSERT/UPDATE only on the 141 non-secret columns.

create or replace function public.admin_set_settings_secrets(
  p_email_secret text default null,
  p_sms_secret text default null,
  p_whatsapp_secret text default null,
  p_ai_secret text default null
)
returns void
language plpgsql
security definer
set search_path = public, private, pg_catalog
as $$
begin
  if not private.is_admin() then
    raise exception 'admin only';
  end if;
  update public.system_settings set
    email_provider_secret_name = coalesce(nullif(p_email_secret, ''), email_provider_secret_name),
    sms_provider_secret_name   = coalesce(nullif(p_sms_secret, ''), sms_provider_secret_name),
    whatsapp_secret_name       = coalesce(nullif(p_whatsapp_secret, ''), whatsapp_secret_name),
    ai_secret_name             = coalesce(nullif(p_ai_secret, ''), ai_secret_name)
  where id = 'global_config';
end $$;

grant execute on function public.admin_set_settings_secrets(text, text, text, text) to authenticated;

revoke insert, update, delete, truncate on public.system_settings from anon;
revoke insert, update, delete on public.system_settings from authenticated;

do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ') into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'system_settings'
    and column_name not in ('email_provider_secret_name', 'sms_provider_secret_name', 'whatsapp_secret_name', 'ai_secret_name');
  execute format('grant insert (%s) on public.system_settings to authenticated', cols);
  execute format('grant update (%s) on public.system_settings to authenticated', cols);
end $$;
