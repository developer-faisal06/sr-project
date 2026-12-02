-- Security hardening (2026-12-02): the database shipped with wide-open
-- "Public all ..." RLS policies (role public, ALL commands, USING true) on
-- 22 tables, and RLS disabled on 9 more — anyone with the site's public
-- anon key could read every user's profile (email, phone, KYC, balances),
-- all platform secrets, orders, ledger and tickets, and could even write.
-- This migration installs own-row/admin policies first, then drops the
-- public policies, enables RLS where it was off, revokes public read on
-- the secret columns of system_settings, and guards profiles money/role
-- columns against self-edits by plain authenticated users.

-- Helper: the caller's own profile id (profiles.id is the SR text id).
create or replace function private.current_profile_id()
returns text language sql stable security definer
set search_path to 'public', 'private', 'pg_catalog'
as $$ select id from public.profiles where auth_user_id = (select auth.uid()) limit 1 $$;

-- ---------- profiles ----------
create policy "SR users view own profile" on public.profiles
  for select to authenticated
  using (auth_user_id = (select auth.uid()) or private.is_admin());
create policy "SR users insert own profile" on public.profiles
  for insert to authenticated
  with check (auth_user_id = (select auth.uid()));
create policy "SR admins manage profiles" on public.profiles
  for all to authenticated
  using (private.is_admin()) with check (private.is_admin());
drop policy "Public all profiles" on public.profiles;

-- Guard: a plain signed-in user updating their own row can never change
-- money, role, status or identity columns. Server contexts (no JWT:
-- pg_cron, definer RPCs), the service role and admins bypass the guard.
create or replace function private.guard_profile_update()
returns trigger language plpgsql security definer
set search_path to 'public', 'private', 'pg_catalog'
as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if (select auth.role()) = 'service_role' or private.is_admin() then return new; end if;
  new.id := old.id; new.auth_user_id := old.auth_user_id; new.email := old.email;
  new.role := old.role; new.status := old.status;
  new.balance := old.balance; new.invested := old.invested;
  new.active_capital := old.active_capital; new.active_investment := old.active_investment;
  new.total_deposited := old.total_deposited;
  new.withdrawable_balance := old.withdrawable_balance;
  new.locked_balance := old.locked_balance; new.locked_deposit := old.locked_deposit;
  new.locked_profit := old.locked_profit;
  new.profit := old.profit; new.today_profit := old.today_profit;
  new.monthly_profit := old.monthly_profit; new.total_profit := old.total_profit;
  new.monthly_profit_pct := old.monthly_profit_pct;
  new.referral := old.referral; new.referral_earned := old.referral_earned;
  new.referral_withdrawn := old.referral_withdrawn;
  new.available_commission := old.available_commission;
  new.pending_commission := old.pending_commission;
  new.locked_referral_commission := old.locked_referral_commission;
  new.reinvestment_balance := old.reinvestment_balance;
  new.total_orders := old.total_orders; new.total_referrals := old.total_referrals;
  new.active_referrals := old.active_referrals; new.team_members := old.team_members;
  new.reg_date := old.reg_date;
  return new;
end $$;
drop trigger if exists guard_profile_update on public.profiles;
create trigger guard_profile_update before update on public.profiles
  for each row execute function private.guard_profile_update();

-- ---------- system_settings ----------
create policy "SR admins insert system settings" on public.system_settings
  for insert to authenticated with check (private.is_admin());
drop policy "Public all system_settings" on public.system_settings;
-- Secrets are readable only by the service role (server mailer/OTP code).
-- Postgres table-level SELECT grants cover every column, so a column-level
-- REVOKE alone does nothing: SELECT is revoked wholesale and re-granted on
-- exactly the non-secret columns.
revoke select on public.system_settings from anon, authenticated;
grant select (id,notice_text,notice_badge,notice_theme,notice_visible,min_deposit,min_referral_withdrawal,lvl1_commission,lvl2_commission,lvl3_commission,lvl4_commission,binance_address,usdt_address,qr_code_url,office_address,support_email,trading_hours,maintenance_mode,updated_at,base_currency,supported_currencies,exchange_rates,currency_converter_enabled,require_email_verification,registration_enabled,deposit_enabled,withdrawal_enabled,reinvestment_enabled,referral_enabled,support_enabled,maintenance_message,max_login_attempts,session_timeout_minutes,binance_enabled,touchngo_enabled,bkash_enabled,nagad_enabled,usdt_enabled,ai_chatbot_enabled,ai_guest_access_enabled,ai_logged_in_access_enabled,ai_provider,ai_model,ai_system_prompt,ai_temperature,ai_max_tokens,ai_daily_message_limit,ai_streaming_enabled,human_support_enabled,whatsapp_enabled,whatsapp_provider,whatsapp_phone_number,whatsapp_phone_number_id,whatsapp_business_account_id,whatsapp_verify_token_name,whatsapp_welcome_message,whatsapp_offline_message,live_support_enabled,live_support_label,live_support_welcome_message,live_support_offline_message,live_support_business_hours,live_support_guest_enabled,live_support_message_limit,live_support_rate_limit,live_support_handoff_enabled,live_support_handoff_keywords,live_support_retention_days,live_support_attachment_enabled,live_support_max_attachment_mb,live_support_sound_enabled,live_support_typing_indicator,live_support_streaming_enabled,live_support_updated_at,support_logo_url,support_ai_avatar_url,support_agent_avatar_url,support_widget_avatar_url,live_support_notifications_enabled,live_support_custom_amount_enabled,support_theme,support_primary_color,support_accent_color,support_header_color,support_user_bubble_color,support_agent_bubble_color,support_text_color,support_widget_position,support_widget_size,support_border_radius,support_open_animation,support_message_animation,support_button_animation,support_animation_speed,support_time_format,support_date_format,support_language,support_quick_replies_enabled,support_typing_indicator_enabled,support_auto_scroll_enabled,support_realtime_enabled,support_center_title,support_center_subtitle,support_center_badge,support_center_response_time,support_center_online_text,support_center_offline_text,support_center_enabled,support_overview_enabled,support_ticket_form_enabled,support_my_tickets_enabled,support_live_chat_enabled,support_faq_enabled,support_contact_enabled,support_quick_actions_enabled,support_section_order,deposit_lock_working_days,referral_lock_working_days,lock_timezone,lock_weekend_days,lock_policy_enabled,email_provider,email_host,email_port,email_encryption,email_from_name,email_from_email,email_fallback_provider,sms_provider,sms_sender_id,sms_country_code,sms_rate_limit_per_day,withdraw_warning_text,invest_warning_text,global_notice_text,global_notice_visible,global_notice_style,site_logo_url,session_duration_days) on public.system_settings to anon, authenticated;
-- Scrub the copies of the secrets inside the (still publicly readable)
-- fallback JSON; the authoritative values stay in the revoked columns and
-- every server reader falls back to them.
update public.system_settings set email_fallback_provider = jsonb_set(
  jsonb_set(
    jsonb_set(coalesce(email_fallback_provider::jsonb, '{}'::jsonb),
              '{smtp_config,pass}', '""'::jsonb),
    '{sms_intl_config,apiKey}', '""'::jsonb),
  '{sms_intl_config,apiSecret}', '""'::jsonb)::text
where id = 'global_config' and email_fallback_provider is not null;

-- ---------- Stage 2: every other wide-open table ----------

-- Own-row (by SR profile id) or admin access for user financial tables.
create policy "SR own or admin select" on public.active_investments for select to authenticated using (user_id = private.current_profile_id() or private.is_admin());
create policy "SR admins manage" on public.active_investments for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public all active_investments" on public.active_investments;

create policy "SR own or admin select" on public.daily_profit_logs for select to authenticated using (user_id = private.current_profile_id() or private.is_admin());
create policy "SR admins manage" on public.daily_profit_logs for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public all daily_profit_logs" on public.daily_profit_logs;

create policy "SR own or admin select" on public.user_monthly_profit for select to authenticated using (user_id = private.current_profile_id() or private.is_admin());
create policy "SR admins manage" on public.user_monthly_profit for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public all user_monthly_profit" on public.user_monthly_profit;

create policy "SR own or admin select" on public.user_portfolio for select to authenticated using (user_id = private.current_profile_id() or private.is_admin());
create policy "SR admins manage" on public.user_portfolio for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public all user_portfolio" on public.user_portfolio;

create policy "SR own or admin select" on public.user_transactions_history for select to authenticated using (user_id = private.current_profile_id() or private.is_admin());
create policy "SR admins manage" on public.user_transactions_history for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public all user_transactions_history" on public.user_transactions_history;

create policy "SR own or admin select" on public.withdrawals for select to authenticated using (user_id = private.current_profile_id() or private.is_admin());
create policy "SR users insert own" on public.withdrawals for insert to authenticated with check (user_id = private.current_profile_id());
create policy "SR admins manage" on public.withdrawals for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public all withdrawals" on public.withdrawals;

drop policy "Public all payout accounts" on public.user_payout_accounts;

-- Notifications: own select/update policies already exist; the client also
-- inserts notifications for other users (e.g. alerting the admin about a
-- deposit), so authenticated insert stays open — reads stay own-only.
create policy "SR authenticated insert" on public.notifications for insert to authenticated with check (true);
create policy "SR admins manage" on public.notifications for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public notifications access" on public.notifications;

-- Support tickets & their messages.
create policy "SR admins manage" on public.support_tickets for all to authenticated using (private.is_admin()) with check (private.is_admin());
create policy "SR users update own tickets" on public.support_tickets for update to authenticated using (user_id = private.current_profile_id()) with check (user_id = private.current_profile_id());
drop policy "Public all support_tickets" on public.support_tickets;

create policy "SR ticket participants read" on public.support_ticket_messages for select to authenticated using (private.is_admin() or ticket_id in (select id from public.support_tickets where user_id = private.current_profile_id()));
create policy "SR ticket participants insert" on public.support_ticket_messages for insert to authenticated with check (private.is_admin() or ticket_id in (select id from public.support_tickets where user_id = private.current_profile_id()));
create policy "SR admins manage" on public.support_ticket_messages for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public all support_ticket_messages" on public.support_ticket_messages;

-- Contact form: anyone may send; only admins may read/reply.
create policy "SR anyone sends contact message" on public.contact_messages for insert to anon, authenticated with check (true);
create policy "SR admins manage" on public.contact_messages for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public all contact_messages" on public.contact_messages;
create policy "SR admins manage" on public.contact_message_replies for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public all contact_message_replies" on public.contact_message_replies;

-- Catalogs & public content: public read, admin write.
create policy "SR admins manage" on public.payment_gateways for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public all payment gateways" on public.payment_gateways;

create policy "SR public read plans" on public.investment_plans for select to anon, authenticated using (true);
create policy "SR admins manage" on public.investment_plans for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public all investment_plans" on public.investment_plans;

create policy "SR public read" on public.support_center_quick_actions for select to anon, authenticated using (true);
create policy "SR admins manage" on public.support_center_quick_actions for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public all support_center_quick_actions" on public.support_center_quick_actions;

create policy "SR public read" on public.support_quick_replies for select to anon, authenticated using (true);
create policy "SR admins manage" on public.support_quick_replies for all to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy "Public all support_quick_replies" on public.support_quick_replies;

create policy "SR public read" on public.ai_knowledge_documents for select to anon, authenticated using (true);
drop policy "Public all ai_knowledge_documents" on public.ai_knowledge_documents;

-- AI provider settings hold API keys: admin-only policies already exist.
drop policy "Public all ai_provider_settings" on public.ai_provider_settings;

-- AI chat: purpose-built guest/user/admin policies already exist.
drop policy "Public all ai_chat_conversations" on public.ai_chat_conversations;
drop policy "Public all ai_chat_messages" on public.ai_chat_messages;

-- ---------- Stage 2b: tables where RLS was switched OFF ----------
alter table public.investment_orders enable row level security;
create policy "SR admins update orders" on public.investment_orders for update to authenticated using (private.is_admin()) with check (private.is_admin());

alter table public.payment_gateway_transactions enable row level security;

alter table public.financial_ledger enable row level security;
create policy "SR own or admin select" on public.financial_ledger for select to authenticated using (user_id = private.current_profile_id() or private.is_admin());
create policy "SR admins manage" on public.financial_ledger for all to authenticated using (private.is_admin()) with check (private.is_admin());

alter table public.email_delivery_logs enable row level security;
create policy "SR admins read" on public.email_delivery_logs for select to authenticated using (private.is_admin());

alter table public.sms_delivery_logs enable row level security;
create policy "SR admins read" on public.sms_delivery_logs for select to authenticated using (private.is_admin());

alter table public.notification_templates enable row level security;
create policy "SR admins manage" on public.notification_templates for all to authenticated using (private.is_admin()) with check (private.is_admin());

alter table public.user_kyc_documents enable row level security;
create policy "SR own or admin select" on public.user_kyc_documents for select to authenticated using (user_id = private.current_profile_id() or private.is_admin());
create policy "SR users insert own" on public.user_kyc_documents for insert to authenticated with check (user_id = private.current_profile_id());
create policy "SR users update own" on public.user_kyc_documents for update to authenticated using (user_id = private.current_profile_id()) with check (user_id = private.current_profile_id());
create policy "SR admins manage" on public.user_kyc_documents for all to authenticated using (private.is_admin()) with check (private.is_admin());

alter table public.user_kyc_profiles enable row level security;
create policy "SR own or admin" on public.user_kyc_profiles for all to authenticated using (user_id = private.current_profile_id() or private.is_admin()) with check (user_id = private.current_profile_id() or private.is_admin());

alter table public.user_kyc_reviews enable row level security;
create policy "SR own read or admin" on public.user_kyc_reviews for select to authenticated using (user_id = private.current_profile_id() or private.is_admin());
create policy "SR admins manage" on public.user_kyc_reviews for all to authenticated using (private.is_admin()) with check (private.is_admin());
