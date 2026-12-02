-- OTP timing + email design settings (companion to the email template
-- manager rework). otp_expiry_minutes defaults to 2 per the owner's
-- spec; email_header_text / email_footer_text drive the shared email
-- shell. Per the standing rule, new non-secret columns get their
-- SELECT grant (public reads) plus INSERT/UPDATE grants for the admin
-- upsert path in the same change.
alter table public.system_settings
  add column if not exists otp_expiry_minutes integer not null default 2,
  add column if not exists email_header_text text not null default '',
  add column if not exists email_footer_text text not null default '';

grant select (otp_expiry_minutes, email_header_text, email_footer_text)
  on public.system_settings to anon, authenticated;
grant insert (otp_expiry_minutes, email_header_text, email_footer_text)
  on public.system_settings to authenticated;
grant update (otp_expiry_minutes, email_header_text, email_footer_text)
  on public.system_settings to authenticated;
