-- Site logo (admin-uploaded branding image shown in headers/nav).
-- Stored as a URL or base64 data URL, same pattern as support_logo_url.
alter table public.system_settings
  add column if not exists site_logo_url text;
