-- The RLS hardening (20261202050000) revoked table-level SELECT on
-- system_settings from anon/authenticated and re-granted it per
-- column for exactly the non-secret columns that existed then.
-- Columns added later are NOT covered by those grants: without this
-- grant, any settings SELECT that names the new columns fails with
-- 42501 for the public roles and the whole settings read collapses
-- (the frontend then falls back to defaults — logo and site info
-- disappear). Rule for the future: every new non-secret
-- system_settings column needs a matching column-level GRANT here
-- plus its entry in SYSTEM_SETTINGS_PUBLIC_COLUMNS (src/services/api.js).
grant select (maintenance_duration_hours, maintenance_ends_at)
  on public.system_settings to anon, authenticated;
