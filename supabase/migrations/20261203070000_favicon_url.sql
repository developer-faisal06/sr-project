-- Admin-uploaded favicon (System Config, next to the Site Logo).
-- Stores a JSON set of optimized PNG data-URIs generated client-side
-- at upload: {"512": "...", "192": "...", "180": "...", "32": "...",
-- "16": "..."}. Per the standing rule for system_settings, the new
-- non-secret column gets its column-level grants in the SAME change:
-- SELECT for anon/authenticated (public reads must not break) and
-- INSERT/UPDATE for authenticated (the admin upsert path). Never a
-- table-level grant — the 4 secret columns stay service-role only.
alter table public.system_settings add column if not exists favicon_url text;
grant select (favicon_url) on public.system_settings to anon, authenticated;
grant insert (favicon_url), update (favicon_url) on public.system_settings to authenticated;
