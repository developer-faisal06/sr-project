import { supabase } from '../lib/supabaseClient';
import { logoRouteUrl } from '../lib/branding';

export const defaultSettings = {
  site_logo_url: '',
  notice_text: 'Welcome to SR Investment. Gold & Commodity markets operate 24/5 — deposits are reviewed promptly by our desk.',
  email_provider: 'smtp',
  email_host: 'smtp.gmail.com',
  email_port: 587,
  email_encryption: 'TLS',
  email_from_name: 'SR INVESTMENT',
  email_from_email: 'no-reply@srinvestment.com',
  email_provider_secret_name: '',
  sms_provider: 'vonage',
  sms_sender_id: 'SRGlobal',
  sms_provider_secret_name: '', // secrets live ONLY in server env vars (Fix 1.4)
  sms_country_code: 'US',
  sms_rate_limit_per_day: 50,
  notice_badge: 'GLOBAL NOTICE',
  notice_theme: 'gold',
  notice_visible: true,
  withdraw_warning_text: 'Notice: First approved deposit and accrued profits require 30 completed working days before withdrawal eligibility. Referral commissions require 30 working days. Weekends (Friday & Saturday) and institutional holidays are excluded.',
  invest_warning_text: 'Notice: Please confirm recipient gateway addresses and network identifiers accurately before confirming deposit proofs.',
  global_notice_text: 'Institutional Gold & Commodity trading operates 24/5. Weekend settlements (Friday & Saturday) are paused for audit rebalancing.',
  global_notice_visible: true,
  global_notice_style: 'warning',
  session_duration_days: 30,
  otp_expiry_minutes: 2,
  email_header_text: '',
  email_footer_text: '',
  email_logo_url: '',
  require_phone_verification: false,
  holiday_notice: '',
  notice_marquee_speed: 0,
  lvl1_commission: 15,
  lvl2_commission: 10,
  lvl3_commission: 5,
  lvl4_commission: 1,
  maintenance_mode: false,
  ai_chatbot_enabled: true,
  deposit_lock_working_days: 30,
  referral_lock_working_days: 30,
  lock_timezone: 'Asia/Dhaka',
  lock_policy_enabled: true,
  ai_guest_access_enabled: true,
  ai_logged_in_access_enabled: true,
  ai_provider: 'gemini',
  ai_model: 'gemini-2.0-flash',
  ai_secret_name: 'sr_ai_gemini_key',
  ai_system_prompt: 'You are the official SR Investment Live Support assistant. Never ask for passwords, OTPs, private keys, or secret payment credentials. Never guarantee profits.',
  support_theme: 'navy-gold',
  support_primary_color: '#071738',
  support_accent_color: '#fbbf24',
  support_header_color: '#0e3b91',
  support_user_bubble_color: '#fbbf24',
  support_agent_bubble_color: '#0c265e',
  support_widget_position: 'bottom-right',
  support_widget_size: 'standard',
  support_border_radius: 'large',
  support_open_animation: 'slide-up',
  support_message_animation: 'fade',
  support_button_animation: 'pulse',
  support_animation_speed: 'normal',
  support_time_format: '24-hour',
  support_date_format: 'DD/MM/YYYY',
  support_language: 'en',
  support_quick_replies_enabled: true,
  support_typing_indicator_enabled: true,
  support_auto_scroll_enabled: true,
  support_realtime_enabled: true,
  support_logo_url: '',
  support_ai_avatar_url: '',
  support_agent_avatar_url: '',
  support_widget_avatar_url: ''
};

// Last database-fetched settings, cached so a returning visitor sees the real
// logo/notice instantly instead of the built-in defaults flashing for a second.
// Public (non-secret) columns of system_settings. The four secret columns
// (email_provider_secret_name, sms_provider_secret_name, whatsapp_secret_name,
// ai_secret_name) are revoked from anon/authenticated at the database level —
// only the service role (server mailer / OTP routes) can read them. A
// select('*') from the browser would be rejected, so client reads use this
// explicit list. Add new non-secret columns here when they are created —
// AND grant SELECT on them to anon/authenticated in the same migration:
// columns created after the hardening have no grant, and one ungranted
// column in this list makes the ENTIRE settings read fail with 42501
// (this is what briefly took the logo/site info off the frontend when
// the maintenance columns were added in 20261202070000).
export const SYSTEM_SETTINGS_PUBLIC_COLUMNS =
  'id,notice_text,notice_badge,notice_theme,notice_visible,min_referral_withdrawal,lvl1_commission,lvl2_commission,lvl3_commission,lvl4_commission,binance_address,usdt_address,qr_code_url,office_address,support_email,trading_hours,maintenance_mode,updated_at,base_currency,supported_currencies,exchange_rates,currency_converter_enabled,require_email_verification,registration_enabled,deposit_enabled,withdrawal_enabled,reinvestment_enabled,referral_enabled,support_enabled,maintenance_message,maintenance_duration_hours,maintenance_ends_at,max_login_attempts,session_timeout_minutes,binance_enabled,touchngo_enabled,bkash_enabled,nagad_enabled,usdt_enabled,ai_chatbot_enabled,ai_guest_access_enabled,ai_logged_in_access_enabled,ai_provider,ai_model,ai_system_prompt,ai_temperature,ai_max_tokens,ai_daily_message_limit,ai_streaming_enabled,human_support_enabled,whatsapp_enabled,whatsapp_provider,whatsapp_phone_number,whatsapp_phone_number_id,whatsapp_business_account_id,whatsapp_verify_token_name,whatsapp_welcome_message,whatsapp_offline_message,live_support_enabled,live_support_label,live_support_welcome_message,live_support_offline_message,live_support_business_hours,live_support_guest_enabled,live_support_message_limit,live_support_rate_limit,live_support_handoff_enabled,live_support_handoff_keywords,live_support_retention_days,live_support_attachment_enabled,live_support_max_attachment_mb,live_support_sound_enabled,live_support_typing_indicator,live_support_streaming_enabled,live_support_updated_at,support_logo_url,support_ai_avatar_url,support_agent_avatar_url,support_widget_avatar_url,live_support_notifications_enabled,live_support_custom_amount_enabled,support_theme,support_primary_color,support_accent_color,support_header_color,support_user_bubble_color,support_agent_bubble_color,support_text_color,support_widget_position,support_widget_size,support_border_radius,support_open_animation,support_message_animation,support_button_animation,support_animation_speed,support_time_format,support_date_format,support_language,support_quick_replies_enabled,support_typing_indicator_enabled,support_auto_scroll_enabled,support_realtime_enabled,support_center_title,support_center_subtitle,support_center_badge,support_center_response_time,support_center_online_text,support_center_offline_text,support_center_enabled,support_overview_enabled,support_ticket_form_enabled,support_my_tickets_enabled,support_live_chat_enabled,support_faq_enabled,support_contact_enabled,support_quick_actions_enabled,support_section_order,deposit_lock_working_days,referral_lock_working_days,lock_timezone,lock_weekend_days,lock_policy_enabled,email_provider,email_host,email_port,email_encryption,email_from_name,email_from_email,email_fallback_provider,sms_provider,sms_sender_id,sms_country_code,sms_rate_limit_per_day,withdraw_warning_text,invest_warning_text,global_notice_text,global_notice_visible,global_notice_style,site_logo_url,session_duration_days,otp_expiry_minutes,email_header_text,email_footer_text,email_logo_url,require_phone_verification,holiday_notice,notice_marquee_speed,favicon_url';

// The site's minimum deposit / investment is dynamic: it is the smallest
// min_amount among the enabled investment plans. The Plan Manager is the
// single source of truth — there is no separate minimum-deposit setting.
export function getSiteMinDeposit(plans) {
  const mins = (plans || [])
    .filter((p) => p && p.enabled !== false)
    .map((p) => Number(p.min_amount))
    .filter((n) => Number.isFinite(n) && n > 0);
  return mins.length ? Math.min(...mins) : 200;
}

export const SETTINGS_CACHE_KEY = 'sr_settings_cache_v1';
// Secret columns must never sit in the local settings cache: caches written
// by older app versions still hold them, and any save that spread the cached
// object back into the settings upsert was rejected by the database.
const stripSettingsSecrets = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  const clean = { ...obj };
  delete clean.email_provider_secret_name;
  delete clean.sms_provider_secret_name;
  delete clean.whatsapp_secret_name;
  delete clean.ai_secret_name;
  return clean;
};
export const loadCachedSettings = () => {
  try {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return { ...defaultSettings, ...stripSettingsSecrets(parsed) };
  } catch { return null; }
};
export const cacheSettings = (s) => {
  try { if (s && typeof s === 'object') localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(stripSettingsSecrets(s))); } catch {}
};

export const defaultPlans = [
  {
    id: 'starter',
    name: 'Starter Plan',
    badgeColor: 'bg-blue-600',
    btnColor: 'bg-blue-600 hover:bg-blue-700',
    amount: '$200',
    roi: '~ 6%',
    min_amount: 200,
    max_amount: 499,
    return_rate: 6,
    is_custom_amount: false,
    popular: false,
    sort_order: 1
  },
  {
    id: 'popular',
    name: 'Popular Plan',
    badgeColor: 'bg-emerald-600',
    btnColor: 'bg-emerald-600 hover:bg-emerald-700',
    amount: '$500',
    roi: '~ 8%',
    min_amount: 500,
    max_amount: 999,
    return_rate: 8,
    is_custom_amount: false,
    popular: true,
    sort_order: 2
  },
  {
    id: 'premium',
    name: 'Premium Plan',
    badgeColor: 'bg-purple-700',
    btnColor: 'bg-purple-700 hover:bg-purple-800',
    amount: '$1,000',
    roi: '~ 10%',
    min_amount: 1000,
    max_amount: 50000,
    return_rate: 10,
    is_custom_amount: false,
    popular: false,
    sort_order: 3
  },
  {
    id: 'custom',
    name: 'Custom Amount',
    badgeColor: 'bg-cyan-600',
    btnColor: 'bg-cyan-600 hover:bg-cyan-700',
    amount: '$200 - $100,000',
    roi: '~ 6-12%',
    min_amount: 200,
    max_amount: 100000,
    return_rate: 6,
    is_custom_amount: true,
    popular: false,
    sort_order: 4
  }
];

// Fetch System Settings strictly from Supabase Database
// The settings row carries two big base64 image blobs (site_logo_url
// ~500 KB, favicon_url ~384 KB). Re-uploading them on EVERY settings
// save made admin saves take seconds on mobile data (Noman's report,
// 2026-12-03). We remember the values the database is known to hold
// and skip re-sending a blob that has not changed — a partial upsert
// leaves untouched columns alone. Seeded by fetchSystemSettings and
// refreshed after every successful save.
const settingsBlobSnapshot = { site_logo_url: undefined, favicon_url: undefined };
function noteSettingsBlobs(obj) {
  if (!obj) return;
  for (const k of ['site_logo_url', 'favicon_url']) {
    if (typeof obj[k] === 'string') settingsBlobSnapshot[k] = obj[k];
  }
}

export async function fetchSystemSettings() {
  try {
    const { data, error } = await supabase.from('system_settings').select(SYSTEM_SETTINGS_PUBLIC_COLUMNS).eq('id', 'global_config').maybeSingle();
    if (error || !data) return defaultSettings;
    noteSettingsBlobs(data);

    let parsedFallback = {};
    if (data.email_fallback_provider) {
      try {
        parsedFallback = JSON.parse(data.email_fallback_provider);
      } catch {}
    }

    const restoredSmtp = parsedFallback.smtp_config || {
      host: data.email_host || 'smtp.gmail.com',
      port: Number(data.email_port || 587),
      user: data.email_from_email || '',
      pass: data.email_provider_secret_name || '',
      fromEmail: data.email_from_email || '',
      fromName: data.email_from_name || 'SR Investment'
    };

    const result = {
      ...defaultSettings,
      ...data,
      smtp_config: restoredSmtp,
      sms_intl_config: parsedFallback.sms_intl_config || undefined,
      email_templates: parsedFallback.templates || undefined,
      email_triggers_config: parsedFallback.triggers || undefined
    };
    // Browser only: hand the UI the cached /branding/logo URL instead
    // of the ~500 KB data-URI, so the logo is a normal cacheable image
    // everywhere it renders. Server-side callers (email logo CID
    // embedding) keep the stored value untouched. The blob snapshot
    // above keeps the RAW value, and updatePlatformSettings strips
    // route URLs from save payloads, so this can never be written
    // back into the database.
    if (typeof window !== 'undefined') {
      result.site_logo_url = logoRouteUrl(result.site_logo_url);
    }
    return result;
  } catch (err) {
    console.error('Database Fetch Error (Settings):', err.message);
    return defaultSettings;
  }
}

// Update System Settings strictly in Supabase Database
export async function saveSystemSettings(settings) {
  return updatePlatformSettings(settings);
}

// Fetch Investment Plans strictly from Supabase Database
export async function fetchPlans() {
  try {
    const { data, error } = await supabase.from('investment_plans').select('*').order('sort_order', { ascending: true });
    if (error || !data || data.length === 0) return defaultPlans;
    return data.map((p) => ({
      ...p,
      badgeColor: p.badge_color || p.badgeColor || 'bg-blue-600',
      btnColor: p.btn_color || p.btnColor || 'bg-blue-600 hover:bg-blue-700'
    }));
  } catch (err) {
    console.error('Database Fetch Error (Plans):', err.message);
    return defaultPlans;
  }
}

// Save Plan strictly in Supabase Database with snake_case mapping
export async function savePlan(plan) {
  const amountStr = plan.amount ? plan.amount.toString().trim() : '200';
  const formattedAmount = amountStr.startsWith('$') ? amountStr : `$${amountStr.replace(/[^0-9,]/g, '')}`;

  const dbPayload = {
    id: plan.id,
    name: plan.name,
    amount: formattedAmount,
    roi: plan.roi,
    badge_color: plan.badgeColor || plan.badge_color || 'bg-blue-600',
    btn_color: plan.btnColor || plan.btn_color || 'bg-blue-600 hover:bg-blue-700',
    popular: !!plan.popular,
    sort_order: Number(plan.sort_order) || 1
  };

  const { data, error } = await supabase.from('investment_plans').upsert(dbPayload).select().single();
  if (error) {
    console.error('Supabase savePlan error:', error);
    throw error;
  }
  return {
    ...data,
    badgeColor: data.badge_color,
    btnColor: data.btn_color
  };
}

// Change a user's role only through the database-side admin authorization function.
// The RPC must verify auth.uid() against an existing admin profile.
export async function updateUserRole(userId, role) {
  const nextRole = role === 'admin' ? 'admin' : 'user';
  try {
    const { data, error } = await supabase.rpc('admin_set_user_role', { target_user_id: userId, next_role: nextRole });
    if (!error) return data;
  } catch (e) {}
  // Fallback: direct update — permitted ONLY for admins by the RLS
  // admin_all policy (migration 20261201000000); for anyone else the
  // database rejects it. No silent success.
  const { data, error } = await supabase.from('profiles').update({ role: nextRole }).eq('id', userId).select().single();
  if (error) throw error;
  return data;
}
export async function updateUserStatus(userId, status) {
  const { data, error } = await supabase
    .from('profiles')
    .update({ status })
    .eq('id', userId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Fix 2.6: user data must NEVER be stored inside settings.ai_system_prompt
// (that column is the AI prompt only). Profiles in Supabase are the single
// user system, so this legacy sync is intentionally a no-op.
export async function syncDatabaseUserLedger(userList) {
  return;
}

export async function fetchDatabaseUserLedger() {
  try {
    const { data } = await supabase.from('system_settings').select('ai_system_prompt').eq('id', 'global_users_ledger').maybeSingle();
    if (data?.ai_system_prompt) {
      const parsed = JSON.parse(data.ai_system_prompt);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {}
  return null;
}

export async function repairAuthLink(profileId) {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (!accessToken) throw new Error('Admin authentication required.');
  const response = await fetch('/api/admin/repair-auth-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ profileId })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result?.success) throw new Error(result?.error || 'Could not repair Auth link.');
  return result;
}

export async function fetchAdminUsers() {
  try {
    const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
    if (!error && Array.isArray(data) && data.length > 0) return data;
  } catch (e) {}

  try {
    const ledger = await fetchDatabaseUserLedger();
    if (ledger && ledger.length > 0) return ledger;
  } catch (e) {}

  return [];
}
export async function createProfileRecord(profile) {
  const payload = {
    id: profile.id || `SR${Math.floor(100000 + Math.random() * 900000)}`,
    name: profile.name || "",
    email: (profile.email || "").trim().toLowerCase(),
    role: profile.role === "admin" ? "admin" : "user",
    account_tier: profile.account_tier || "PROSPECT",
    phone: profile.phone || null,
    country: profile.country || null,
    currency: profile.currency || 'USD',
    timezone: profile.timezone || 'Asia/Dhaka',
    avatar_url: profile.avatar_url || null,
    invested: 0,
    profit: 0,
    today_profit: 0,
    total_profit: 0,
    referral_earned: 0,
    balance: 0,
    withdrawable_balance: 0,
    reinvestment_balance: 0,
    locked_deposit: 0,
    locked_profit: 0,
    status: profile.status || "Active"
  };
  if (!profile.password || profile.password.trim().length < 6) {
    throw new Error('A valid password is required to create a login account.');
  }

  const { data: authData, error: authError } = await supabase.auth.signUp({
    email: payload.email,
    password: profile.password.trim(),
    options: { data: { full_name: payload.name, phone: payload.phone } }
  });
  if (authError || !authData?.user?.id) {
    throw new Error(authError?.message || 'Could not create the Supabase Auth account. No profile was created.');
  }
  payload.auth_user_id = authData.user.id;

  const { data, error } = await supabase.from("profiles").upsert(payload, { onConflict: "id" }).select().single();
  if (error) throw error;

  // Send a welcome verification email via SMTP
  try {
    await sendEmailVerificationOtp(payload.email, 'Account Registration & Welcome');
  } catch (e) {}

  return data;
}

export async function updateProfileRecord(profile) {
  const updatePayload = {
    id: profile.id,
    name: profile.name,
    email: profile.email ? profile.email.trim().toLowerCase() : undefined,
    phone: profile.phone || null,
    avatar_url: profile.avatar_url || null,
    country: profile.country || null,
    role: profile.role === "admin" ? "admin" : "user",
    account_tier: profile.account_tier || "PROSPECT",
    currency: profile.currency || "USD",
    timezone: profile.timezone || "Asia/Dhaka",
    invested: Number(profile.invested ?? 0),
    profit: Number(profile.profit ?? 0),
    referral_earned: Number(profile.referral ?? profile.referral_earned ?? 0),
    balance: Number(profile.balance ?? 0),
    status: profile.status || "Active"
  };
  Object.keys(updatePayload).forEach(k => updatePayload[k] === undefined && delete updatePayload[k]);

  // Update in global users ledger table so all instances immediately have it
  try {
    const ledger = await fetchDatabaseUserLedger();
    let updatedLedger = ledger || [];
    const exists = updatedLedger.some(u => u.id === profile.id || u.email?.toLowerCase() === profile.email?.toLowerCase());
    if (exists) {
      updatedLedger = updatedLedger.map(u => (u.id === profile.id || u.email?.toLowerCase() === profile.email?.toLowerCase()) ? { ...u, ...updatePayload } : u);
    } else {
      updatedLedger.push(updatePayload);
    }
    await syncDatabaseUserLedger(updatedLedger);
  } catch (ledgerErr) {}

  try {
    const { data, error } = await supabase.from("profiles").upsert(updatePayload, { onConflict: "id" }).select().maybeSingle();
    if (!error && data) return data;
  } catch (e) {}

  try {
    const { data, error } = await supabase.from("profiles").update(updatePayload).eq("id", profile.id).select().maybeSingle();
    if (!error && data) return data;
  } catch (e) {}

  if (profile.password && profile.password.trim().length >= 6) {
    try { await supabase.auth.updateUser({ password: profile.password.trim() }); } catch (e) {}
  }
  return updatePayload;
}

export async function deleteProfileRecord(userId) {
  // Also remove from global users ledger table
  try {
    const ledger = await fetchDatabaseUserLedger();
    if (ledger) {
      const updated = ledger.filter(u => u.id !== userId && u.email?.toLowerCase() !== String(userId).toLowerCase());
      await syncDatabaseUserLedger(updated);
    }
  } catch (e) {}

  try {
    const { data, error } = await supabase.from("profiles").delete().eq("id", userId);
    if (error) console.warn("Supabase deleteProfileRecord error:", error.message);
    return data;
  } catch (err) {
    console.warn("deleteProfileRecord note:", err);
    return null;
  }
}

export const defaultPaymentGateways = [
  { code: 'binance_pay', name: 'Binance Pay', enabled: true, deposit_enabled: false, withdrawal_enabled: true, currency: 'USDT', network: 'Binance', account_identifier: 'binance@srinvestment.com', instructions: 'Pay using Binance Pay ID or QR.', sort_order: 1 },
  { code: 'usdt_trc20', name: 'USDT (TRC-20)', enabled: true, deposit_enabled: true, withdrawal_enabled: true, currency: 'USDT', network: 'TRON (TRC20)', account_identifier: 'TJy5aWcBUHhBxG88qaqL1G4FXpMb2nYUCK', instructions: 'Send USDT via TRON network only.', sort_order: 2 },
  { code: 'touchngo', name: "Touch 'n Go eWallet", enabled: true, deposit_enabled: false, withdrawal_enabled: true, currency: 'MYR', network: 'Wallet', account_identifier: '0120000000', instructions: 'Pay via Touch n Go eWallet.', sort_order: 3 },
  { code: 'bank_transfer', name: 'Bank Transfer', enabled: true, deposit_enabled: false, withdrawal_enabled: true, currency: 'USD', network: 'Bank Wire / Local Bank', account_identifier: 'SR Investment Capital Limited (Routing: 090271822)', instructions: 'Withdraw directly to any local or international bank account.', sort_order: 4 },
  { code: 'payoneer', name: 'Payoneer', enabled: true, deposit_enabled: false, withdrawal_enabled: true, currency: 'USD', network: 'Payoneer', account_identifier: '', instructions: 'Withdraw to your Payoneer account (email).', sort_order: 5 },
  { code: 'wise', name: 'Wise', enabled: true, deposit_enabled: false, withdrawal_enabled: true, currency: 'USD', network: 'Wise', account_identifier: '', instructions: 'Withdraw to your Wise account (email or IBAN).', sort_order: 6 },
  { code: 'paypal', name: 'PayPal', enabled: true, deposit_enabled: false, withdrawal_enabled: true, currency: 'USD', network: 'PayPal', account_identifier: '', instructions: 'Withdraw to your PayPal account (email).', sort_order: 7 }
];

export async function fetchPaymentGateways(enabledOnly = false) {
  try {
    let query = supabase.from('payment_gateways').select('*').order('sort_order', { ascending: true });
    const { data, error } = await query;
    if (!error && Array.isArray(data) && data.length > 0) {
      // Fix R9.3: ALL admin-configured gateways are shown, including bKash/Nagad/Rocket.
      const cleanData = data;
      if (enabledOnly) {
        return cleanData.filter(g => Boolean(g.enabled) && g.deposit_enabled !== false);
      }
      return cleanData;
    }
  } catch (e) {}

  // Fallback ONLY if table doesn't exist yet or network error
  const fallback = defaultPaymentGateways;
  return enabledOnly ? fallback.filter(g => Boolean(g.enabled) && g.deposit_enabled !== false) : fallback;
}


export async function createInvestmentOrder(order) {
  const refVal = order.referral_id || null;
  const safeOrder = {
    user_id: order.user_id,
    plan_id: order.plan_id,
    gateway_code: order.gateway_code,
    amount: Number(order.amount),
    currency: order.currency || 'USD',
    payment_transaction_id: order.payment_transaction_id || null,
    status: order.status || 'Pending',
    admin_note: (order.transaction_reference || order.reference || order.txHash) ? ('[TXID: ' + String(order.transaction_reference || order.reference || order.txHash).trim() + ']' + (refVal ? (' [Ref: ' + refVal + ']') : '')) : (order.admin_note || (refVal ? ('Ref: ' + refVal) : null))
  };
  const { data, error } = await supabase.from('investment_orders').insert(safeOrder).select().single();
  if (error) throw error;

  // Insert notification for Admin when a new deposit order is placed
  await notifyAdmin({
    category: 'DEPOSIT',
    eventType: 'NEW_DEPOSIT_ORDER',
    title: 'New Deposit Submitted',
    message: `User ${order.user_id} submitted a deposit of ${order.amount} ${order.currency || 'USD'} (${order.gateway_code || 'Gateway'})`,
    relatedId: data.id ? String(data.id) : null,
    relatedType: 'DEPOSIT'
  });

  // User-facing "deposit received / under review" email (trigger-gated
  // in the mailer). Admin gets NO email for deposits — only the in-app
  // notification above.
  try {
    const { data: profile } = await supabase.from('profiles').select('email, name').eq('id', order.user_id).maybeSingle();
    if (profile?.email) {
      dispatchApprovalEmail('DEPOSIT_REQUESTED', {
        to: profile.email,
        name: profile.name || order.user_id,
        amount: Number(order.amount),
        currency: order.currency || 'USD',
        gateway: order.gateway_code || 'Payment Gateway',
        orderId: data.id
      }).catch(() => {});
    }
  } catch (mailErr) {}

  return data;
}

export async function createPaymentProof(proof) {
  const refVal = proof.referral_id || null;
  const safeProof = {
    user_id: proof.user_id,
    gateway_code: proof.gateway_code,
    amount: Number(proof.amount),
    currency: proof.currency || 'USD',
    transaction_reference: proof.transaction_reference,
    proof_url: proof.proof_url || null,
    status: proof.status || 'Pending',
    admin_note: proof.admin_note || (refVal ? `Ref: ${refVal}` : null)
  };
  const { data, error } = await supabase.from('payment_gateway_transactions').insert(safeProof).select().single();
  if (error) throw error;
  return data;
}

export async function approveInvestmentOrder(orderId, reviewNote = '') {
  // Fix R1 / 2.2: approval is a SINGLE server-side operation.
  // The admin_approve_investment_order RPC does everything exactly once:
  // profile totals, the active_investments row with the plan-% snapshot,
  // the 30-working-day lock, the ledger entry, the notification, and the
  // 4-level LOCKED referral commissions. The previous client-side sync
  // block re-did all of it (double-counted capital, referral paid twice,
  // instantly and unlocked) and the direct-update fallback bypassed the
  // money logic entirely — both are removed. If the RPC fails, the
  // approval has NOT happened and the admin sees the error.
  const { data, error } = await supabase.rpc('admin_approve_investment_order', {
    target_order_id: orderId,
    review_note: reviewNote || null
  });
  if (error) throw error;
  return data;
}

export async function fetchInvestmentOrdersForAdmin({ status = null, limit = 200 } = {}) {
  try {
    let query = supabase.from('investment_orders').select(`
      *,
      payment_gateway_transactions (
        id,
        transaction_reference,
        amount,
        currency,
        status,
        device_info,
        created_at
      )
    `).order('created_at', { ascending: false }).limit(limit);
    if (status) query = query.eq('status', status);
    const { data, error } = await query;
    if (!error && data) {
      const pgIds = data.map((o) => o.payment_transaction_id).filter(Boolean);
      if (pgIds.length > 0) {
        try {
          const { data: pgList } = await supabase.from('payment_gateway_transactions').select('id, transaction_reference, amount, device_info, admin_note').in('id', pgIds);
          if (pgList && pgList.length > 0) {
            const pgMap = pgList.reduce((acc, p) => { acc[p.id] = p; return acc; }, {});
            data.forEach((o) => {
              if (pgMap[o.payment_transaction_id]) {
                o.payment_gateway_transactions = { ...(pgMap[o.payment_transaction_id] || {}), ...(o.payment_gateway_transactions || {}) };
              }
            });
          }
        } catch (e0) {}
      }
      const userIds = [...new Set(data.map((o) => o.user_id).filter(Boolean))];
      let profileMap = {};
      if (userIds.length > 0) {
        try {
          const { data: profiles } = await supabase.from('profiles').select('id, name, email').in('id', userIds);
          if (profiles) {
            profileMap = profiles.reduce((acc, p) => {
              acc[p.id] = p;
              return acc;
            }, {});
          }
        } catch {}
      }
      return data.map((o) => ({
        ...o,
        user_name: profileMap[o.user_id]?.name || o.user_name || '—',
        user_email: profileMap[o.user_id]?.email || o.user_email || null
      }));
    }
  } catch (e) {}

  // Fallback if join fails or schema cache is not yet refreshed
  try {
    let query = supabase.from('investment_orders').select('*').order('created_at', { ascending: false }).limit(limit);
    if (status) query = query.eq('status', status);
    const { data, error } = await query;
    if (error) throw error;
    const orders = data || [];
    const userIds = [...new Set(orders.map((o) => o.user_id).filter(Boolean))];
    let profileMap = {};
    const pgIds = (orders || []).map((o) => o.payment_transaction_id).filter(Boolean);
    if (pgIds.length > 0) {
      try {
        const { data: pgList } = await supabase.from('payment_gateway_transactions').select('id, transaction_reference, amount, device_info, admin_note').in('id', pgIds);
        if (pgList && pgList.length > 0) {
          const pgMap = pgList.reduce((acc, p) => { acc[p.id] = p; return acc; }, {});
          orders.forEach((o) => {
            if (pgMap[o.payment_transaction_id]) {
              o.payment_gateway_transactions = { ...(pgMap[o.payment_transaction_id] || {}), ...(o.payment_gateway_transactions || {}) };
            }
          });
        }
      } catch (e0) {}
    }
    if (userIds.length > 0) {
      try {
        const { data: profiles } = await supabase.from('profiles').select('id, name, email').in('id', userIds);
        if (profiles) {
          profileMap = profiles.reduce((acc, p) => {
            acc[p.id] = p;
            return acc;
          }, {});
        }
      } catch {}
    }
    return orders.map((o) => ({
      ...o,
      user_name: profileMap[o.user_id]?.name || o.user_name || '—',
      user_email: profileMap[o.user_id]?.email || o.user_email || null
    }));
  } catch (err) {
    throw err;
  }
}

export async function fetchKycProfilesForAdmin({ status = null, limit = 200 } = {}) {
  let query = supabase.from('user_kyc_profiles').select('*').order('created_at', { ascending: false }).limit(limit);
  if (status) query = query.eq('kyc_status', status);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function fetchMyKycProfile(userId) {
  if (!userId) return null;
  // Unified single profiles table query
  try {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (!error && data) return data;
  } catch (e) {}
  const { data } = await supabase.from('user_kyc_profiles').select('*').eq('user_id', userId).maybeSingle();
  return data || null;
}

export async function fetchKycDocumentList(userId) {
  if (!userId) return [];
  const { data, error } = await supabase.from('user_kyc_documents').select('*').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function saveKycDocument(doc) {
  const { data, error } = await supabase.from('user_kyc_documents').upsert({
    id: doc.id ?? undefined,
    user_id: doc.user_id,
    kyc_profile_id: doc.kyc_profile_id ?? doc.user_id,
    doc_type: doc.doc_type,
    storage_path: doc.storage_path,
    status: 'PENDING',
    created_at: new Date().toISOString(),
    reviewer_note: doc.reviewer_note ?? null,
    reviewed_by: doc.reviewed_by ?? null,
    reviewed_at: doc.reviewed_at ?? null
  }, { onConflict: 'id' }).select().single();
  if (error) throw error;
  return data;
}

export async function submitKycProfile(profile) {
  // Sync directly to unified single profiles table
  try {
    await supabase.from('profiles').update({
      legal_name: profile.legal_name ?? null,
      country: profile.country ?? null,
      kyc_status: 'SUBMITTED',
      updated_at: new Date().toISOString()
    }).eq('id', profile.user_id);
  } catch (e) {}

  const { data, error } = await supabase.from('user_kyc_profiles').upsert({
    user_id: profile.user_id,
    legal_name: profile.legal_name ?? null,
    date_of_birth: profile.date_of_birth ?? null,
    nationality: profile.nationality ?? null,
    country: profile.country ?? null,
    address_line: profile.address_line ?? null,
    city: profile.city ?? null,
    state: profile.state ?? null,
    postal_code: profile.postal_code ?? null,
    tax_residency: profile.tax_residency ?? null,
    source_of_funds: profile.source_of_funds ?? null,
    source_of_income: profile.source_of_income ?? null,
    kyc_status: 'SUBMITTED',
    submitted_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }, { onConflict: 'user_id' }).select().maybeSingle();

  // Admin alert: a KYC submission is waiting for review.
  await notifyAdmin({
    category: 'KYC',
    eventType: 'KYC_SUBMITTED',
    title: 'KYC Submitted for Review',
    message: `User ${profile.user_id} submitted KYC documents${profile.legal_name ? ` under the name ${profile.legal_name}` : ''}. Please review them in KYC Review.`,
    relatedId: profile.user_id,
    relatedType: 'KYC'
  });
  return data || profile;
}

export async function reviewKycProfile({ userId, status, note = '', reviewerId = null }) {
  if (!userId) throw new Error('User id is required');
  // Sync directly to unified single profiles table
  try {
    await supabase.from('profiles').update({
      kyc_status: status,
      updated_at: new Date().toISOString()
    }).eq('id', userId);
  } catch (e) {}

  const body = {
    user_id: userId,
    kyc_status: status,
    review_note: note || null,
    reviewer_id: reviewerId,
    updated_at: new Date().toISOString(),
    approved_at: status === 'APPROVED' ? new Date().toISOString() : null,
    expires_at: status === 'APPROVED' ? null : null
  };
  const { data, error } = await supabase.from('user_kyc_profiles').upsert(body, { onConflict: 'user_id' }).select().maybeSingle();
  return data || body;
}

export async function fetchMyInvestmentOrders(userId) {
  const { data, error } = await supabase.from('investment_orders').select('*').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function fetchMyWithdrawals(userId) {
  const { data, error } = await supabase.from('withdrawals').select('*').eq('user_id', userId).order('date_created', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function fetchWithdrawalsForAdmin({ status = null, limit = 200 } = {}) {
  let query = supabase.from('withdrawals').select('*').order('date_created', { ascending: false }).limit(limit);
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function submitWithdrawal({ userId, amount, gatewayCode, account }) {
  const { data, error } = await supabase.rpc('submit_withdrawal', { target_user_id: userId, target_amount: Number(amount), target_gateway_code: gatewayCode, target_account: account });
  if (error) throw error;

  // Admin alert: a withdrawal request needs admin review.
  await notifyAdmin({
    category: 'WITHDRAWAL',
    eventType: 'NEW_WITHDRAWAL_REQUEST',
    title: 'New Withdrawal Request',
    message: `User ${userId} requested a withdrawal of ${Number(amount)} USD (${gatewayCode || 'Gateway'}) to ${account || 'saved account'}.`,
    relatedId: (data && typeof data === 'object' && data.id) ? data.id : null,
    relatedType: 'WITHDRAWAL'
  });

  // User-facing "withdrawal request received" email (trigger-gated).
  try {
    const { data: profile } = await supabase.from('profiles').select('email, name').eq('id', userId).maybeSingle();
    if (profile?.email) {
      dispatchApprovalEmail('WITHDRAWAL_REQUESTED', {
        to: profile.email,
        name: profile.name || userId,
        amount: Number(amount),
        currency: 'USD',
        gateway: gatewayCode || 'Payout Gateway',
        account: account || ''
      }).catch(() => {});
    }
  } catch (mailErr) {}

  return data;
}

export async function updatePaymentGateway(gateway) {
  const payload = {
    code: gateway.code,
    name: gateway.name || 'Gateway',
    enabled: gateway.enabled !== undefined ? Boolean(gateway.enabled) : true,
    deposit_enabled: gateway.deposit_enabled !== undefined ? Boolean(gateway.deposit_enabled) : true,
    withdrawal_enabled: gateway.withdrawal_enabled !== undefined ? Boolean(gateway.withdrawal_enabled) : false,
    currency: gateway.currency || 'USD',
    network: gateway.network || null,
    account_identifier: gateway.account_identifier || null,
    qr_code_url: gateway.qr_code_url || null,
    instructions: gateway.instructions || null,
    fee_percent: Number(gateway.fee_percent ?? 0),
    min_amount: Number(gateway.min_amount ?? 0),
    max_amount: gateway.max_amount ? Number(gateway.max_amount) : null,
    sort_order: Number(gateway.sort_order ?? 1),
    updated_at: new Date().toISOString()
  };
  Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);

  try {
    const { data, error } = await supabase.from('payment_gateways').upsert(payload, { onConflict: 'code' }).select().single();
    if (!error && data) return data;
  } catch (e) {}

  try {
    const { data, error } = await supabase.rpc('admin_update_payment_gateway', { gateway_payload: gateway });
    if (!error && data) return data;
  } catch (e) {}

  // Fix R8: never pretend a failed save succeeded.
  throw new Error('Could not save the payment gateway. Check your connection and admin permissions.');
}

export async function reviewWithdrawal(withdrawalId, decision, reason = '', payoutReference = '') {
  try {
    const { data, error } = await supabase.rpc('admin_review_withdrawal', { target_withdrawal_id: withdrawalId, decision, review_reason: reason || null, payout_reference: payoutReference || null });
    if (!error && data) return data;
  } catch (e) {}

  // Fix R2: NO direct-table fallback — the RPC performs the balance
  // hold/release and state-transition checks. If it fails, the review
  // has not happened and the admin must see the error.
  throw new Error('Withdrawal review RPC failed');
  const { data, error } = await supabase.from('withdrawals')
    .update({ 
      status: nextStatus,
      rejection_reason: reason || null,
      payout_reference: payoutReference || null,
      closed_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .eq('id', withdrawalId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function createReferralCommissionLock({ referrerId, referredUserId, amount, referralId = null }) {
  try {
    const { data, error } = await supabase.rpc('create_referral_commission_lock', { target_referrer_id: referrerId, target_referred_user_id: referredUserId, target_amount: Number(amount), target_referral_id: referralId || null });
    if (!error && data) return data;
  } catch (e) {}
  
  const payload = {
    referrer_id: referrerId,
    referred_user_id: referredUserId,
    referral_id: referralId,
    commission_amount: Number(amount),
    lock_days: 30,
    status: 'Locked',
    created_at: new Date().toISOString()
  };
  const { data, error } = await supabase.from('referral_commission_locks').insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function updatePlatformSettings(settings) {
  const payload = { id: 'global_config', ...settings, updated_at: new Date().toISOString() };

  // Package templates, triggers, and the NON-SECRET parts of smtp/sms config
  // into email_fallback_provider JSON. That JSON is readable by anyone, so
  // secrets must never be packed into it — they live only in the protected
  // *_secret_name columns (service-role read only).
  const fallbackData = {
    smtp_config: settings.smtp_config ? { ...settings.smtp_config, pass: '' } : settings.smtp_config,
    sms_intl_config: settings.sms_intl_config ? { ...settings.sms_intl_config, apiKey: '', apiSecret: '' } : settings.sms_intl_config,
    triggers: settings.email_triggers_config,
    templates: settings.email_templates
  };
  payload.email_fallback_provider = JSON.stringify(fallbackData);

  if (settings.smtp_config) {
    payload.email_host = settings.smtp_config.host;
    payload.email_port = Number(settings.smtp_config.port || 587);
    payload.email_from_email = settings.smtp_config.fromEmail || settings.smtp_config.user;
    payload.email_from_name = settings.smtp_config.fromName;
    payload.email_provider = 'smtp';
  }
  // Secrets NEVER travel inside the settings upsert. An upsert that touches
  // a column this role cannot SELECT is rejected wholesale (42501
  // "permission denied for table system_settings") — that is why SystemConfig
  // saves kept failing whenever a secret value rode along (typed into a
  // form, or carried in from the local settings cache). Collect any
  // non-blank secret values and route them through the admin-only
  // SECURITY DEFINER RPC after the upsert; blank means "keep the stored
  // value", exactly as before.
  const secretValues = {
    p_email_secret: payload.email_provider_secret_name || settings.smtp_config?.pass || null,
    p_sms_secret: payload.sms_provider_secret_name && payload.sms_provider_secret_name !== ':' ? payload.sms_provider_secret_name : null,
    p_whatsapp_secret: payload.whatsapp_secret_name || null,
    p_ai_secret: payload.ai_secret_name || null
  };
  delete payload.email_provider_secret_name;
  delete payload.sms_provider_secret_name;
  delete payload.whatsapp_secret_name;
  delete payload.ai_secret_name;

  // Delete non-column fields to prevent PGRST204 errors. min_deposit is
  // deleted too: that settings column was retired — the site minimum is
  // now derived from the plans (see getSiteMinDeposit), and a stale
  // cached settings object may still carry the key.
  delete payload.smtp_config;
  delete payload.sms_intl_config;
  delete payload.email_templates;
  delete payload.email_triggers_config;
  delete payload.min_deposit;

  // A /branding/ route URL is our own presentation-layer stand-in for
  // a stored image blob (see fetchSystemSettings) — it must NEVER be
  // written back as the stored value. Drop it from the payload; the
  // stored blob stays exactly as it is.
  for (const k of ['site_logo_url', 'favicon_url']) {
    if (typeof payload[k] === 'string' && payload[k].startsWith('/branding/')) delete payload[k];
  }

  // Skip re-uploading UNCHANGED image blobs: the upsert only updates
  // the columns it is given, so omitting an unchanged ~500 KB logo /
  // ~384 KB favicon keeps the stored value and shrinks a typical
  // settings save from ~900 KB to a few KB.
  for (const k of ['site_logo_url', 'favicon_url']) {
    if (typeof payload[k] === 'string' && settingsBlobSnapshot[k] === payload[k]) delete payload[k];
  }

  // No .select() returning: the secret columns are revoked for this role,
  // so a returning * would be rejected. The saved object is rebuilt from
  // the payload that was written.
  const { error } = await supabase.from('system_settings').upsert(payload);
  if (error) throw error;
  noteSettingsBlobs(settings);
  if (Object.values(secretValues).some(Boolean)) {
    const { error: secretError } = await supabase.rpc('admin_set_settings_secrets', secretValues);
    if (secretError) throw secretError;
  }
  return {
    ...defaultSettings,
    ...payload,
    ...(typeof settings.site_logo_url === 'string' ? { site_logo_url: settings.site_logo_url } : {}),
    ...(typeof settings.favicon_url === 'string' ? { favicon_url: settings.favicon_url } : {}),
    smtp_config: settings.smtp_config,
    sms_intl_config: settings.sms_intl_config,
    email_templates: settings.email_templates,
    email_triggers_config: settings.email_triggers_config
  };
}

// Update the currently authenticated user's profile through the secure RPC.
export async function updateMyProfile(profile) {
  try {
    const { data, error } = await supabase.rpc('update_my_profile', {
      new_name: profile.name ?? null,
      new_phone: profile.phone ?? null,
      new_country: profile.country ?? null,
      new_avatar_url: profile.avatar_url ?? null,
      new_timezone: profile.timezone ?? null,
      new_language: profile.language ?? null,
      new_currency: profile.currency ?? null,
      new_notification_preferences: profile.notification_preferences ?? null,
      new_dashboard_preferences: profile.dashboard_preferences ?? null,
      new_display_name: profile.display_name ?? null,
      new_email_preferences: profile.email_preferences ?? null
    });
    if (!error && data) return data;
  } catch (e) {}

  // Direct table upsert/update fallback
  const { data: sessionData } = await supabase.auth.getSession();
  const authId = sessionData?.session?.user?.id;
  if (!authId) throw new Error('Authentication required');

  const updatePayload = {
    name: profile.name,
    phone: profile.phone || null,
    country: profile.country || null,
    avatar_url: profile.avatar_url || null,
    timezone: profile.timezone || null,
    currency: profile.currency || null,
    notification_preferences: profile.notification_preferences || null,
    updated_at: new Date().toISOString()
  };
  if (profile.display_name !== undefined) updatePayload.display_name = profile.display_name || '';
  if (profile.email_preferences !== undefined) updatePayload.email_preferences = profile.email_preferences || {};
  Object.keys(updatePayload).forEach(k => updatePayload[k] === undefined && delete updatePayload[k]);

  const { data, error } = await supabase.from('profiles').update(updatePayload).eq('auth_user_id', authId).select().maybeSingle();
  if (error) throw error;
  return data;
}

// Delete Plan strictly from Supabase Database
export async function deletePlan(planId) {
  const { error } = await supabase.from('investment_plans').delete().eq('id', planId);
  if (error) {
    console.error('Supabase deletePlan error:', error);
    throw error;
  }
}
// Submit Contact Inquiry to Supabase
export async function submitContactInquiry(inquiry) {
  try {
    const { data, error } = await supabase.from('contact_messages').insert([inquiry]).select().single();
    if (error) throw error;
    return data;
  } catch (err) {
    console.warn('Saving inquiry locally:', err.message);
    return inquiry;
  }
}

// Fetch Contact Inquiries for Admin
const LIVE_GUEST_KEY = 'sr_live_support_guest_token';

export function getLiveGuestToken() {
  const existing = localStorage.getItem(LIVE_GUEST_KEY);
  if (existing) return existing;
  const token = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  localStorage.setItem(LIVE_GUEST_KEY, token);
  return token;
}

export async function createLiveConversation({ userId = null, guestToken = null, title = 'Live Support Conversation', userName = null, userEmail = null, userAvatarUrl = null } = {}) {
  const payload = {
    user_id: userId,
    guest_token: guestToken,
    visitor_type: userId ? 'LOGGED_USER' : 'GUEST',
    title,
    status: 'OPEN',
    user_name: userName,
    user_email: userEmail,
    user_avatar_url: userAvatarUrl,
    last_message_at: new Date().toISOString()
  };
  const { data, error } = await supabase.from('ai_chat_conversations').insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function fetchLiveMessages(conversationId) {
  const { data, error } = await supabase.from('ai_chat_messages').select('*').eq('conversation_id', conversationId).order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function saveLiveMessage(message) {
  const { data, error } = await supabase.from('ai_chat_messages').insert({ ...message, message_status: message.message_status || 'SENT' }).select().single();
  if (error) throw error;
  if (message.sender_type === 'USER') {
    const { data: conversation } = await supabase.from('ai_chat_conversations').select('unread_for_admin').eq('id', message.conversation_id).single();
    await supabase.from('ai_chat_conversations').update({ last_message_at: new Date().toISOString(), updated_at: new Date().toISOString(), unread_for_admin: Number(conversation?.unread_for_admin || 0) + 1 }).eq('id', message.conversation_id);
  } else {
    await supabase.from('ai_chat_conversations').update({ last_message_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', message.conversation_id);
  }
  return data;
}

export async function linkGuestConversationToUser({ guestToken, userId, userName, userEmail, userAvatarUrl }) {
  if (!guestToken || !userId) return null;
  const { data, error } = await supabase.from('ai_chat_conversations').update({ user_id: userId, visitor_type: 'LOGGED_USER', user_name: userName || null, user_email: userEmail || null, user_avatar_url: userAvatarUrl || null, updated_at: new Date().toISOString() }).eq('guest_token', guestToken).is('user_id', null).select();
  if (error) throw error;
  return data || [];
}

export async function fetchUserLiveConversation({ userId, guestToken }) {
  let query = supabase.from('ai_chat_conversations').select('*').order('updated_at', { ascending: false }).limit(1);
  if (userId) query = query.eq('user_id', userId);
  else if (guestToken) query = query.eq('guest_token', guestToken).is('user_id', null);
  else return null;
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function createSupportTicket(ticket, firstMessage) {
  const { data: sessionData } = await supabase.auth.getSession();
  // The project supports a local demo fallback profile. A valid profile ID is
  // therefore sufficient for ticket creation when no Supabase Auth session exists.
  if (!ticket?.user_id) throw new Error('Your profile ID is missing. Please reload your dashboard and try again.');
  const payload = { ...ticket, visitor_type: 'LOGGED_USER', status: ticket.status || 'OPEN', priority: ticket.priority || 'NORMAL', unread_for_admin: 1, unread_for_user: 0 };
  const { data, error } = await supabase.from('support_tickets').insert(payload).select().single();
  if (error) throw new Error(`Ticket could not be created: ${error.message}`);
  if (firstMessage) {
    const { error: messageError } = await supabase.from('support_ticket_messages').insert({ ticket_id: data.id, sender_type: 'USER', sender_id: ticket.user_id, content: firstMessage, message_status: 'SENT' });
    if (messageError) {
      await supabase.from('support_tickets').delete().eq('id', data.id);
      throw new Error(`Ticket message could not be saved: ${messageError.message}`);
    }
  }
  // Admin alert: a new support ticket was opened.
  await notifyAdmin({
    category: 'TICKET',
    eventType: 'NEW_SUPPORT_TICKET',
    title: 'New Support Ticket',
    message: `User ${ticket.user_id} opened a support ticket: "${ticket.subject || 'Support request'}"${ticket.category ? ` (${ticket.category})` : ''}.`,
    relatedId: data.id,
    relatedType: 'TICKET'
  });
  return data;
}

export async function fetchMySupportTickets(userId) {
  const { data, error } = await supabase.from('support_tickets').select('*').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function fetchSupportTicketMessages(ticketId) {
  const { data, error } = await supabase.from('support_ticket_messages').select('*').eq('ticket_id', ticketId).order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function sendSupportTicketUserReply({ ticketId, content, userId }) {
  const { data: ticket } = await supabase.from('support_tickets').select('status').eq('id', ticketId).single();
  if (ticket?.status === 'CLOSED') throw new Error('This ticket is closed. Reopen it before sending a new message.');
  const { data, error } = await supabase.from('support_ticket_messages').insert({ ticket_id: ticketId, sender_type: 'USER', sender_id: userId, content, message_status: 'SENT' }).select().single();
  if (error) throw error;
  const { data: existingTicket } = await supabase.from('support_tickets').select('unread_for_admin').eq('id', ticketId).single();
  await supabase.from('support_tickets').update({ status: 'OPEN', updated_at: new Date().toISOString(), last_reply_at: new Date().toISOString(), unread_for_admin: Number(existingTicket?.unread_for_admin || 0) + 1 }).eq('id', ticketId);
  return data;
}

export async function updateMessageStatus(messageId, status) {
  const values = { message_status: status };
  if (status === 'DELIVERED') values.delivered_at = new Date().toISOString();
  if (status === 'SEEN') values.seen_at = new Date().toISOString();
  const { data, error } = await supabase.from('ai_chat_messages').update(values).eq('id', messageId).select().single();
  if (error) throw error;
  return data;
}

async function invokeLiveSupport(body) {
  const { data, error } = await supabase.functions.invoke('live-support-chat', { body });
  if (error) {
    const message = error.message || '';
    if (/failed to send a request|not found|fetch/i.test(message)) {
      throw new Error('Live Support server is not deployed. Deploy the live-support-chat Edge Function first.');
    }
    // FunctionsHttpError: the Edge Function ran but returned a non-2xx JSON body.
    // Surface the server-provided reason instead of the generic "non-2xx" message.
    if (error.context && typeof error.context.json === 'function') {
      try {
        const payload = await error.context.json();
        if (payload?.error) throw new Error(payload.error);
      } catch (parseError) {
        if (parseError instanceof Error && parseError.message !== 'Failed to parse') throw parseError;
      }
    }
    throw new Error(message || 'Live Support request failed.');
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function discoverGeminiModels() {
  const data = await invokeLiveSupport({ action: 'list_models' });
  return data?.models || [];
}

export async function requestLiveAi({ conversationId, message, userId = null }) {
  return invokeLiveSupport({ conversation_id: conversationId, message, user_id: userId });
}

export async function requestHumanSupport(conversationId, userId = null) {
  const { data, error } = await supabase.from('ai_chat_conversations').update({ status: 'WAITING_FOR_HUMAN', handoff_requested: true, updated_at: new Date().toISOString() }).eq('id', conversationId).select().single();
  if (error) throw error;
  const ticket = await supabase.from('support_tickets').insert({ user_id: userId, subject: 'Live Support Handoff', category: 'Live Chat', priority: 'NORMAL', status: 'OPEN' }).select().single();
  if (ticket.error) throw ticket.error;
  return { conversation: data, ticket: ticket.data };
}

export async function fetchAiProviders() {
  const { data, error } = await supabase.from('ai_provider_settings').select('*').order('id');
  if (error) throw error;
  return data || [];
}

export async function saveAiProvider(provider) {
  const { data, error } = await supabase.from('ai_provider_settings').upsert(provider).select().single();
  if (error) throw error;
  return data;
}

export async function saveAiSystemSettings(payload) {
  return updatePlatformSettings(payload);
}

export async function fetchKnowledgeDocuments() {
  const { data, error } = await supabase.from('ai_knowledge_documents').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function saveSupportFaq(faq) {
  const { data, error } = await supabase.from('ai_knowledge_documents').upsert({ ...faq, category: faq.category || 'General FAQ', status: faq.status || 'PUBLISHED', is_public: faq.is_public ?? true }).select().single();
  if (error) throw error;
  return data;
}

export async function deleteSupportFaq(id) {
  const { error } = await supabase.from('ai_knowledge_documents').delete().eq('id', id);
  if (error) throw error;
}

export async function saveKnowledgeDocument(document) {
  const { data, error } = await supabase.from('ai_knowledge_documents').insert(document).select().single();
  if (error) throw error;
  return data;
}

export async function updateKnowledgeDocument(id, document) {
  const { data, error } = await supabase.from('ai_knowledge_documents').update(document).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteKnowledgeDocument(id) {
  const { data, error } = await supabase.from('ai_knowledge_documents').delete().eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function fetchAdminUnreadCounts() {
  const [{ data: conversations, error: conversationError }, { data: tickets, error: ticketError }, { data: inbox, error: inboxError }] = await Promise.all([
    supabase.from('ai_chat_conversations').select('unread_for_admin,status'),
    supabase.from('support_tickets').select('unread_for_admin,status'),
    supabase.from('contact_messages').select('is_read')
  ]);
  if (conversationError) console.warn('Admin conversation badge load failed:', conversationError.message);
  if (ticketError) console.warn('Admin ticket badge load failed:', ticketError.message);
  if (inboxError) console.warn('Admin inbox badge load failed:', inboxError.message);
  return {
    messages: (conversations || []).reduce((sum, row) => sum + Number(row.unread_for_admin || 0), 0),
    tickets: (tickets || []).reduce((sum, row) => sum + Number(row.unread_for_admin || 0), 0),
    inbox: (inbox || []).filter((row) => !row.is_read).length
  };
}

export async function fetchLiveConversations() {
  const [{ data: conversations, error: conversationsError }, { data: messages, error: messagesError }] = await Promise.all([
    supabase.from('ai_chat_conversations').select('*').order('updated_at', { ascending: false }),
    supabase.from('ai_chat_messages').select('conversation_id')
  ]);
  if (conversationsError) throw conversationsError;
  if (messagesError) throw messagesError;
  const counts = (messages || []).reduce((result, message) => {
    result[message.conversation_id] = (result[message.conversation_id] || 0) + 1;
    return result;
  }, {});
  const userIds = [...new Set((conversations || []).map((conversation) => conversation.user_id).filter(Boolean))];
  let profiles = [];
  if (userIds.length) {
    const { data, error } = await supabase.from('profiles').select('id,name,email,avatar_url,phone,status,account_tier').in('id', userIds);
    if (!error) profiles = data || [];
  }
  const profileMap = Object.fromEntries(profiles.map((profile) => [profile.id, profile]));
  return (conversations || []).map((conversation) => ({
    ...conversation,
    profile: profileMap[conversation.user_id] || null,
    display_name: profileMap[conversation.user_id]?.name || conversation.user_name || (conversation.guest_token ? 'Guest User' : 'Unknown User'),
    display_email: profileMap[conversation.user_id]?.email || conversation.user_email || null,
    display_avatar_url: profileMap[conversation.user_id]?.avatar_url || conversation.user_avatar_url || null,
    visitor_type: conversation.user_id ? 'LOGGED_USER' : 'GUEST',
    display_guest_id: conversation.guest_token ? `GUEST-${String(conversation.guest_token).slice(0, 8)}` : null,
    message_count: counts[conversation.id] || 0
  }));
}

export async function markConversationSeen(conversationId, viewer = 'USER') {
  const field = viewer === 'ADMIN' ? 'unread_for_admin' : 'unread_for_user';
  const { error } = await supabase.from('ai_chat_conversations').update({ [field]: 0 }).eq('id', conversationId);
  if (error) throw error;
  return true;
}

export async function markTicketSeen(ticketId, viewer = 'USER') {
  const field = viewer === 'ADMIN' ? 'unread_for_admin' : 'unread_for_user';
  const { data, error } = await supabase.from('support_tickets').update({ [field]: 0 }).eq('id', ticketId).select('id,unread_for_admin,unread_for_user').single();
  if (error) throw error;
  return data;
}

export async function fetchConversationMessages(conversationId) {
  const { data, error } = await supabase.from('ai_chat_messages').select('*').eq('conversation_id', conversationId).order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function sendAgentReply({ conversationId, content, agentId = null, replyToMessageId = null, quotedContent = null, agentName = 'Support Agent', agentAvatarUrl = null }) {
  const { data, error } = await supabase.from('ai_chat_messages').insert({ conversation_id: conversationId, sender_type: 'AGENT', sender_id: agentId, sender_name: agentName, sender_avatar_url: agentAvatarUrl, content, reply_to_message_id: replyToMessageId, quoted_content: quotedContent, thread_id: replyToMessageId, message_status: 'SENT' }).select().single();
  if (error) throw error;
  // The message is the primary operation. Conversation status is a helpful
  // secondary update and must not make an already-sent reply look failed.
  await supabase.from('ai_chat_conversations').update({ status: 'ANSWERED', updated_at: new Date().toISOString(), last_message_at: new Date().toISOString(), unread_for_user: 1 }).eq('id', conversationId);
  return data;
}

export async function updateConversationStatus(conversationId, status) {
  const { data, error } = await supabase.from('ai_chat_conversations').update({ status, updated_at: new Date().toISOString() }).eq('id', conversationId).select().single();
  if (error) throw error;
  return data;
}

export async function fetchSupportTickets() {
  const { data, error } = await supabase.from('support_tickets').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function sendSupportTicketReply({ ticketId, content, senderId = null }) {
  const { data: ticket } = await supabase.from('support_tickets').select('status').eq('id', ticketId).single();
  if (ticket?.status === 'CLOSED') throw new Error('This ticket is closed. Reopen it before replying.');
  const { data, error } = await supabase.from('support_ticket_messages').insert({ ticket_id: ticketId, sender_type: 'AGENT', sender_id: senderId, content, message_status: 'SENT' }).select().single();
  if (error) throw error;
  const { error: ticketError } = await supabase.from('support_tickets').update({ status: 'IN_PROGRESS', updated_at: new Date().toISOString(), last_reply_at: new Date().toISOString(), unread_for_user: 1 }).eq('id', ticketId);
  if (ticketError) throw ticketError;
  return data;
}

export async function updateSupportTicket(ticketId, values) {
  const { data: current } = await supabase.from('support_tickets').select('status').eq('id', ticketId).single();
  if (current?.status === 'CLOSED') throw new Error('Closed tickets cannot be reopened or modified.');
  const nextValues = { ...values, updated_at: new Date().toISOString() };
  if (nextValues.status !== 'CLOSED' && values.status) throw new Error('Only closing a ticket is allowed from the active ticket state.');
  if (nextValues.status === 'CLOSED') { nextValues.unread_for_admin = 0; nextValues.unread_for_user = 0; nextValues.closed_at = new Date().toISOString(); nextValues.closed_by = 'ADMIN'; }
  const { data, error } = await supabase.from('support_tickets').update(nextValues).eq('id', ticketId).select().single();
  if (error) throw error;
  return data;
}

export async function saveWhatsappSettings(settings) {
  const { data, error } = await supabase.from('whatsapp_settings').upsert({ id: 'global_whatsapp', ...settings }).select().single();
  if (error) throw error;
  return data;
}

export async function fetchSupportCenterQuickActions(enabledOnly = false) {
  let query = supabase.from('support_center_quick_actions').select('*').order('sort_order', { ascending: true });
  if (enabledOnly) query = query.eq('enabled', true);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function saveSupportCenterQuickAction(action) {
  const { data, error } = await supabase.from('support_center_quick_actions').upsert(action).select().single();
  if (error) throw error;
  return data;
}

export async function deleteSupportCenterQuickAction(id) {
  const { error } = await supabase.from('support_center_quick_actions').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchWithdrawalEligibility(userId) {
  if (!userId) return null;
  const { data, error } = await supabase.rpc('get_withdrawal_eligibility', { target_user_id: userId });
  if (error) throw error;
  return data;
}

export async function fetchUserWithdrawalLocks(userId) {
  if (!userId) return [];
  const { data, error } = await supabase.from('user_withdrawal_locks').select('*').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function fetchReferralCommissionLocks(userId) {
  if (!userId) return [];
  const { data, error } = await supabase.from('referral_commission_locks').select('*').eq('referrer_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function fetchDownlineMembers(userId) {
  if (!userId) return [];
  try {
    // 0. Preferred path: get_my_downline() RPC (migration
    // 20261203100000). Profiles are own/admin-only and
    // referral_network has no user SELECT policy since the RLS
    // hardening, so the panel reads the caller's own downline
    // through this narrow SECURITY DEFINER function — it returns
    // only name, level, invested, commission, status, join date.
    const { data: rpcRows, error: rpcError } = await supabase.rpc('get_my_downline');
    if (!rpcError && Array.isArray(rpcRows) && rpcRows.length > 0) {
      return rpcRows.map((r) => ({
        id: r.referred_id,
        name: r.name || r.referred_id,
        level: `Level ${r.level || 1}`,
        invested: Number(r.invested || 0),
        commission: Number(r.commission_earned || 0),
        status: r.status || 'Active',
        joinedAt: r.joined_at || null
      }));
    }

    // 1. Check referral_network
    const { data: network, error } = await supabase
      .from('referral_network')
      .select('*')
      .eq('referrer_id', userId)
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(network) && network.length > 0) {
      const memberIds = [...new Set(network.map(n => n.referred_id).filter(Boolean))];
      let memberMap = {};
      if (memberIds.length > 0) {
        const { data: profiles } = await supabase.from('profiles').select('id, name, invested, account_tier, status').in('id', memberIds);
        if (profiles) {
          memberMap = profiles.reduce((acc, p) => { acc[p.id] = p; return acc; }, {});
        }
      }
      return network.map((n) => {
        const p = memberMap[n.referred_id];
        return {
          id: n.referred_id,
          name: p?.name || n.referred_id,
          level: `Level ${n.level || 1}`,
          invested: Number(p?.invested || 0),
          commission: Number(n.commission_earned || 0),
          status: p?.status || 'Active'
        };
      });
    }

    // 2. Check referral_commission_locks
    const { data: locks } = await supabase
      .from('referral_commission_locks')
      .select('*')
      .eq('referrer_id', userId)
      .order('created_at', { ascending: false });

    if (Array.isArray(locks) && locks.length > 0) {
      const memberIds = [...new Set(locks.map(l => l.referred_user_id).filter(Boolean))];
      let memberMap = {};
      if (memberIds.length > 0) {
        const { data: profiles } = await supabase.from('profiles').select('id, name, invested, status').in('id', memberIds);
        if (profiles) {
          memberMap = profiles.reduce((acc, p) => { acc[p.id] = p; return acc; }, {});
        }
      }
      return locks.map((l, i) => {
        const p = memberMap[l.referred_user_id];
        return {
          id: l.referred_user_id || `MBR-${i + 1}`,
          name: p?.name || l.referred_user_id || 'Partner',
          level: 'Level 1',
          invested: Number(p?.invested || 0),
          commission: Number(l.commission_amount || 0),
          status: p?.status || l.status || 'Active'
        };
      });
    }
  } catch (e) {
    console.error('Error fetching downline members:', e);
  }
  return [];
}

// Own-profile referral counters for the user Referral summary cards
// (profiles are own-readable, so a plain select is safe here).
export async function fetchMyReferralSummary(userId) {
  if (!userId) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('referral_earned, referral_withdrawn, total_referrals, team_members, active_referrals')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Admin Network Tree: any user's full 4-level downline via the
// admin-only RPC (migration 20261203110000). Returns flat rows with
// parent_id so the panel can render a nested tree.
export async function fetchAdminDownlineTree(rootId) {
  if (!rootId) return [];
  const { data, error } = await supabase.rpc('admin_get_downline_tree', { root_id: rootId });
  if (error) throw error;
  return (data || []).map((r) => ({
    id: r.referred_id,
    parentId: r.parent_id,
    name: r.name || r.referred_id,
    email: r.email || '',
    level: Number(r.level || 1),
    invested: Number(r.invested || 0),
    commission: Number(r.commission_earned || 0),
    status: r.status || 'Active',
    joinedAt: r.joined_at || null
  }));
}

export function subscribeToUserRealtime(userId, handlers = {}) {
  if (!userId) return () => {};
  const channel = supabase.channel(`user-${userId}-realtime-${Math.random().toString(36).slice(2, 9)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` }, handlers.profile || (() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'investment_orders', filter: `user_id=eq.${userId}` }, (p) => {
      handlers.transactions?.(p);
      handlers.orders?.(p);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'active_investments', filter: `user_id=eq.${userId}` }, (p) => {
      handlers.investments?.(p);
      handlers.transactions?.(p);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'withdrawals', filter: `user_id=eq.${userId}` }, handlers.transactions || (() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'financial_ledger', filter: `user_id=eq.${userId}` }, handlers.transactions || (() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'user_withdrawal_locks', filter: `user_id=eq.${userId}` }, handlers.locks || (() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'referral_commission_locks', filter: `referrer_id=eq.${userId}` }, handlers.referrals || (() => {}))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${userId}` }, handlers.notifications || (() => {}))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ai_chat_messages' }, handlers.chat || (() => {}))
    .subscribe();
  return () => { supabase.removeChannel(channel); };
}

export async function markNotificationSeen(id) {
  const { data, error } = await supabase.from('notifications').update({ is_seen: true, seen_at: new Date().toISOString() }).eq('id', id).select().single();
  if (error) throw error;
  return data;
}
export async function fetchAllWithdrawalLocks({ status = null, limit = 200 } = {}) {
  let query = supabase.from('user_withdrawal_locks').select('*').order('created_at', { ascending: false }).limit(limit);
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function createManualWithdrawalLock({ userId, lockType = 'MANUAL_HOLD', amount, days, reason }) {
  const { data, error } = await supabase.rpc('admin_create_manual_lock', { target_user_id: userId, target_lock_type: lockType, target_amount: Number(amount), target_days: Number(days), target_reason: reason });
  if (error) throw error;
  return data;
}

export async function releaseWithdrawalLock(lockId, reason) {
  const { data, error } = await supabase.rpc('admin_release_lock', { target_lock_id: lockId, release_reason: reason });
  if (error) throw error;
  return data;
}

export async function validateWithdrawalEligibility(userId, amount) {
  const { data, error } = await supabase.rpc('validate_withdrawal_eligibility', { target_user_id: userId, requested_amount: Number(amount) });
  if (error) throw error;
  return data;
}




// Broadcast a notification to EVERYONE (all users + the admin feed):
// a single row with recipient_type 'ALL', which fetchNotifications
// includes for every signed-in account. Used whenever the admin
// publishes a notice or updates user-facing platform data — every
// admin update notifies everybody, in real time.
export async function broadcastNotification({ title, message, eventType = 'GLOBAL_NOTICE', category = 'SYSTEM', relatedType = 'NOTICE' }) {
  const { data, error } = await supabase.from('notifications').insert({
    recipient_id: 'ALL',
    recipient_type: 'ALL',
    category: String(category || 'SYSTEM').slice(0, 40),
    event_type: String(eventType || 'GLOBAL_NOTICE').slice(0, 60),
    title: String(title || 'Site Update').slice(0, 120),
    message: String(message || '').slice(0, 900),
    related_id: null,
    related_type: relatedType
  }).select().maybeSingle();
  if (error) throw error;
  return data;
}

export async function broadcastSiteNotice({ title, message }) {
  return broadcastNotification({ title, message });
}

// Broadcast rows (recipient_type 'ALL') are shared by everyone, so
// their read state cannot live in the row itself — one user marking
// it read must not clear another user's badge. Each user keeps the
// ids of broadcasts they have read in localStorage instead.
const READ_BROADCASTS_KEY = 'sr_read_broadcasts_v1';
export function getReadBroadcastIds() {
  try { return new Set(JSON.parse(localStorage.getItem(READ_BROADCASTS_KEY) || '[]')); } catch { return new Set(); }
}
export function markBroadcastsRead(ids) {
  try {
    const set = getReadBroadcastIds();
    (ids || []).forEach((id) => set.add(id));
    localStorage.setItem(READ_BROADCASTS_KEY, JSON.stringify([...set].slice(-300)));
  } catch {}
}
export function withBroadcastReadState(item) {
  if (item?.recipient_type === 'ALL' && !item.is_read && getReadBroadcastIds().has(item.id)) {
    return { ...item, is_read: true, is_seen: true };
  }
  return item;
}

export async function fetchNotifications({ recipientId = null, isAdmin = false, limit = 30 } = {}) {
  let query = supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(limit);
  if (isAdmin) query = query.or(`recipient_type.eq.ADMIN,recipient_type.eq.ALL`);
  else if (recipientId) query = query.or(`recipient_type.eq.ALL,and(recipient_type.eq.USER,recipient_id.eq.${recipientId})`);
  else return [];
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function markNotificationRead(id) {
  const { data, error } = await supabase.from('notifications').update({ is_read: true, read_at: new Date().toISOString() }).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function markAllNotificationsRead({ recipientId = null, isAdmin = false } = {}) {
  let query = supabase.from('notifications').update({ is_read: true, is_seen: true, read_at: new Date().toISOString(), seen_at: new Date().toISOString() }).eq('is_read', false);
  if (isAdmin) query = query.in('recipient_type', ['ADMIN', 'ALL']);
  else if (recipientId) query = query.or(`recipient_type.eq.ALL,and(recipient_type.eq.USER,recipient_id.eq.${recipientId})`);
  else return;
  const { error } = await query;
  if (error) throw error;
}

// Fire-and-forget alert for the admin side: every meaningful user
// action (deposit, withdrawal request, KYC submission, support
// ticket, ...) lands as one row addressed to recipient 'ADMIN' in the
// notifications table. The admin bell and the admin Notifications tab
// both read those rows. Never throws — a failed alert must not break
// the user's own action.
export async function notifyAdmin({ category = 'SYSTEM', eventType = 'USER_ACTIVITY', title, message, relatedId = null, relatedType = null } = {}) {
  if (!title) return;
  try {
    await supabase.from('notifications').insert({
      recipient_id: 'ADMIN',
      recipient_type: 'ADMIN',
      category,
      event_type: eventType,
      title,
      message: message || '',
      related_id: relatedId != null ? String(relatedId) : null,
      related_type: relatedType,
      is_read: false,
      is_seen: false,
      created_at: new Date().toISOString()
    });
  } catch (e) {
    console.error('Failed to notify admin:', e);
  }
}

export async function createNotification(notification) {
  const { data, error } = await supabase.from('notifications').insert(notification).select().single();
  if (error) throw error;
  return data;
}

export async function fetchContactInquiries() {
  const { data, error } = await supabase.from('contact_messages').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function updateContactInquiry(id, values) {
  const { data, error } = await supabase.from('contact_messages').update({ ...values, updated_at: new Date().toISOString() }).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function fetchContactReplies(messageId) {
  const { data, error } = await supabase.from('contact_message_replies').select('*').eq('contact_message_id', messageId).order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function sendContactReply({ messageId, content, senderId = null }) {
  const { data, error } = await supabase.from('contact_message_replies').insert({ contact_message_id: messageId, sender_type: 'ADMIN', sender_id: senderId, content, message_status: 'SENT' }).select().single();
  if (error) throw error;
  await updateContactInquiry(messageId, { is_read: true });
  return data;
}

// ==========================================
// REAL-TIME HOLIDAY & SITE SETTINGS APIS
// ==========================================

export async function fetchHolidays() {
  try {
    const [datedResult, recurringResult] = await Promise.all([
      supabase.from('working_day_calendars').select('*').eq('enabled', true).order('holiday_date', { ascending: true }),
      supabase.from('recurring_holidays').select('*').eq('enabled', true).order('day_of_week', { ascending: true })
    ]);
    if (datedResult.error) throw datedResult.error;
    if (recurringResult.error) throw recurringResult.error;
    const dated = (datedResult.data || []).map((row) => ({
      id: row.id,
      kind: 'DATED',
      date: row.holiday_date,
      is_recurring_day: false,
      day_of_week: null,
      title: row.holiday_name,
      created_at: row.created_at
    }));
    const recurring = (recurringResult.data || []).map((row) => ({
      id: row.id,
      kind: 'RECURRING',
      date: null,
      is_recurring_day: true,
      day_of_week: row.day_of_week,
      title: row.title,
      created_at: row.created_at
    }));
    return [...dated, ...recurring];
  } catch (err) {
    console.warn('Fetch holidays warning:', err.message);
    return [];
  }
}

export async function createHolidaysWithNotification({
  dates = [],
  isRecurring = false,
  dayOfWeek = null,
  title = 'Bank / Market Holiday',
  notificationMessage = ''
}) {
  const records = [];

  if (isRecurring && dayOfWeek !== null && dayOfWeek !== undefined) {
    records.push({
      date: null,
      is_recurring_day: true,
      day_of_week: Number(dayOfWeek),
      title: title.trim() || 'Weekly Recurring Holiday',
      created_at: new Date().toISOString()
    });
  } else if (Array.isArray(dates) && dates.length > 0) {
    dates.forEach((dateStr) => {
      records.push({
        date: dateStr,
        is_recurring_day: false,
        day_of_week: null,
        title: title.trim() || 'Official Market Holiday',
        created_at: new Date().toISOString()
      });
    });
  } else {
    throw new Error('Please provide at least one date or select a recurring day of the week.');
  }

  const { data: inserted, error: holidayErr } = await supabase
    .rpc('admin_create_holiday_schedule', {
      holiday_records: records,
      notification_message: notificationMessage.trim() || null
    });
  if (holidayErr) throw holidayErr;

  return inserted;
}

export async function deleteHoliday(id, kind = 'DATED') {
  const { data, error } = await supabase.rpc('admin_delete_holiday_schedule', {
    target_id: Number(id),
    target_kind: kind
  });
  if (error) throw error;
  return data;
}

export async function updateSiteSettings(values) {
  const { data, error } = await supabase.rpc('admin_update_lock_site_settings', {
    new_values: values
  });
  if (error) throw error;
  return data;
}

export function subscribeToPlatformRealtime(callbacks = {}) {
  const channel = supabase.channel(`platform-global-realtime-${Math.random().toString(36).slice(2, 9)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'system_settings' }, (payload) => {
      callbacks.onSettingsChange?.(payload.new || payload);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'working_day_calendars' }, (payload) => {
      callbacks.onHolidaysChange?.(payload);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'recurring_holidays' }, (payload) => {
      callbacks.onHolidaysChange?.(payload);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'investment_plans' }, (payload) => {
      callbacks.onPlansChange?.(payload);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'withdrawals' }, (payload) => {
      callbacks.onWithdrawalsChange?.(payload);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'investment_orders' }, (payload) => {
      callbacks.onOrdersChange?.(payload);
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) => {
      callbacks.onNotificationInsert?.(payload.new);
    })
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function fetchDailyProfitLogs(limit = 100) {
  try {
    const { data, error } = await supabase.from('daily_profit_logs').select('*').order('credited_at', { ascending: false }).limit(limit);
    if (!error && data) return data;
  } catch (e) {}
  return [];
}
export async function uploadGatewayQr(gatewayCode, file) {
  const extension = file.name.split('.').pop()?.toLowerCase() || 'png';
  const filePath = `${gatewayCode}.${extension}`;
  try {
    const { data: existing } = await supabase.storage.from('gateway-qr').list('', { search: gatewayCode });
    if (existing?.length) {
      await supabase.storage.from('gateway-qr').remove(existing.map(f => f.name));
    }
  } catch (_) {}
  const { error } = await supabase.storage.from('gateway-qr').upload(filePath, file, { upsert: true, contentType: file.type });
  if (error) throw error;
  const { data: urlData } = supabase.storage.from('gateway-qr').getPublicUrl(filePath);
  return urlData.publicUrl + '?t=' + Date.now();
}

export async function deleteGatewayQr(gatewayCode) {
  try {
    const { data: existing } = await supabase.storage.from('gateway-qr').list('', { search: gatewayCode });
    if (existing?.length) {
      await supabase.storage.from('gateway-qr').remove(existing.map(f => f.name));
    }
  } catch (_) {}
}

export async function fetchUserPayoutAccounts(userId) {
  if (!userId) return [];
  const { data, error } = await supabase.from('user_payout_accounts').select('*').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function saveUserPayoutAccount(account) {
  const { data, error } = await supabase.from('user_payout_accounts').insert(account).select().single();
  if (error) throw error;
  return data;
}

export async function deleteUserPayoutAccount(accountId) {
  const { error } = await supabase.from('user_payout_accounts').delete().eq('id', accountId);
  if (error) throw error;
  return true;
}

export async function rejectInvestmentOrder(orderId, reviewNote = '') {
  try {
    const { data, error } = await supabase.rpc('admin_reject_investment_order', { target_order_id: orderId, review_note: reviewNote || null });
    if (!error && data) return data;
  } catch (e) {}
  const { data, error } = await supabase.from('investment_orders')
    .update({ status: 'Rejected', admin_note: reviewNote || null })
    .eq('id', orderId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function fetchMyTransactions(userId) {
  if (!userId) return [];
  try {
    const [ordersRes, withdrawalsRes, ledgerRes] = await Promise.all([
      supabase.from('investment_orders').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      supabase.from('withdrawals').select('*').eq('user_id', userId).order('date_created', { ascending: false }),
      supabase.from('financial_ledger').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    ]);

    const txs = [];

    (ordersRes.data || []).forEach(ord => {
      const normStatus = (ord.status || 'Pending').trim();
      const isApproved = normStatus === 'Approved' || normStatus === 'Completed' || normStatus === 'ACTIVE';
      const isRejected = normStatus === 'Rejected' || normStatus === 'Cancelled';
      // Show the admin's actual decision: Approved / Rejected / Pending.
      const displayStatus = isApproved ? 'Approved' : isRejected ? 'Rejected' : 'Pending';

      txs.push({
        txn_id: `DEP-${ord.id}`,
        date_time: new Date(ord.created_at || Date.now()).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        type: 'Deposit',
        amount: Number(ord.amount || 0),
        method: ord.gateway_code ? ord.gateway_code.toUpperCase() : 'Gateway',
        status: displayStatus,
        raw_status: ord.status,
        admin_note: ord.admin_note || null,
        created_at: ord.created_at || new Date().toISOString()
      });
    });

    (withdrawalsRes.data || []).forEach(w => {
      const normStatus = (w.status || 'Pending').trim();
      const isPaid = normStatus === 'Paid' || normStatus === 'PAID';
      const isApproved = normStatus === 'Approved' || normStatus === 'Completed';
      const isRejected = normStatus === 'Rejected' || normStatus === 'Cancelled';
      const displayStatus = isPaid ? 'Paid' : isApproved ? 'Approved' : isRejected ? 'Rejected' : 'Pending';

      txs.push({
        txn_id: `WDR-${w.id}`,
        date_time: new Date(w.date_created || Date.now()).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        type: 'Withdrawal',
        amount: Number(w.amount || 0),
        method: w.method || 'Bank / Wallet',
        status: displayStatus,
        raw_status: w.status,
        admin_note: w.admin_note || w.reason || null,
        created_at: w.date_created || new Date().toISOString()
      });
    });

    (ledgerRes.data || []).forEach(l => {
      if (l.event_type === 'DEPOSIT_LOCKED') return;
      let type = 'Profit Credit';
      if (l.event_type?.includes('REINVEST')) type = 'Reinvestment';
      else if (l.event_type?.includes('REFERRAL')) type = 'Referral Commission';
      else if (l.event_type?.includes('WITHDRAWAL')) type = 'Withdrawal';

      txs.push({
        txn_id: `LED-${l.id}`,
        date_time: new Date(l.created_at || Date.now()).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        type: type,
        amount: Number(l.amount || 0),
        method: l.reason || 'Platform Ledger',
        status: 'Completed',
        raw_status: 'Completed',
        admin_note: null,
        created_at: l.created_at || new Date().toISOString()
      });
    });

    txs.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return txs;
  } catch (err) {
    console.error('Error fetching transactions:', err);
    return [];
  }
}


export async function creditDailyProfitsAdmin() {
  // Rates are NOT passed from the client: each active investment earns
  // its own plan % snapshotted at approval (read from the DB by the
  // admin_credit_daily_profits function). The monthly_roi argument is
  // kept in the RPC signature only for backward compatibility.
  try {
    const { data, error } = await supabase.rpc('admin_credit_daily_profits', { monthly_roi: null });
    if (!error && data !== null) return data;
  } catch (e) {}
  return 0;
}

export async function sendPhoneVerificationOtp(phone) {
  const normalizedPhone = String(phone || '').replace(/[\s()-]/g, '');
  if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) throw new Error('Use a valid phone number with country code.');
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  const response = await fetch('/api/auth/phone/send-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    body: JSON.stringify({ phone: normalizedPhone })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result?.success) throw new Error(result?.error || 'SMS OTP could not be sent.');
  return result;
}

export async function verifyPhoneOtp(phone, otp) {
  const normalizedPhone = String(phone || '').replace(/[\s()-]/g, '');
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  const response = await fetch('/api/auth/phone/verify-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    body: JSON.stringify({ phone: normalizedPhone, otp: String(otp || '').trim() })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result?.success) throw new Error(result?.error || 'Invalid or expired phone OTP.');
  return result;
}
export async function dispatchApprovalEmail(type, payload) {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token;
    const res = await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify({ type, payload })
    });
    const result = await res.json().catch(() => ({}));
    if (!res.ok || !result?.success) {
      return { success: false, error: result?.error || `Email server returned ${res.status}` };
    }
    return result;
  } catch (err) {
    console.warn('Dispatch email warning:', err);
    return { success: false, error: err?.message || 'Email service unavailable' };
  }
}

// Dispatch any emails queued by DB money functions (daily profit,
// referral commissions). Safe to call opportunistically (admin
// dashboard mount, after a manual profit run); the server route is
// admin/CRON_SECRET authorized and no-ops when the queue is empty.
export async function processEmailQueue() {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) return { success: false, error: 'No session' };
    const res = await fetch('/api/cron/email-queue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` }
    });
    return await res.json().catch(() => ({}));
  } catch (err) {
    return { success: false, error: err?.message || 'Queue unavailable' };
  }
}

// Dispatch browser push notifications for any not-yet-pushed rows in
// the notifications table. Safe to call opportunistically (realtime
// notification arrival, dashboard mounts); the server route accepts
// any signed-in session or CRON_SECRET and no-ops when nothing waits.
let pushDispatchInFlight = false;
export async function processPushQueue() {
  if (pushDispatchInFlight) return { success: false, error: 'In flight' };
  pushDispatchInFlight = true;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) return { success: false, error: 'No session' };
    const res = await fetch('/api/cron/push-dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` }
    });
    return await res.json().catch(() => ({}));
  } catch (err) {
    return { success: false, error: err?.message || 'Push dispatch unavailable' };
  } finally {
    pushDispatchInFlight = false;
  }
}

// Referral capture: a visitor landing with ?ref=<profile id or email>
// is stored so the signup flow can pass it to Supabase as the
// `referred_by` user metadata the DB signup trigger reads.
export function captureReferralFromUrl() {
  try {
    if (typeof window === 'undefined') return null;
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref && ref.trim()) {
      localStorage.setItem('sr_referred_by', ref.trim());
      return ref.trim();
    }
    return localStorage.getItem('sr_referred_by');
  } catch {
    return null;
  }
}

export function getStoredReferrer() {
  try {
    return localStorage.getItem('sr_referred_by') || null;
  } catch {
    return null;
  }
}

export function mapOtpPurpose(purpose = '') {
  const p = String(purpose).toLowerCase();
  if (p.includes('regist')) return 'register';
  if (p.includes('password') || p.includes('reset') || p.includes('forgot')) return 'password_reset';
  if (p.includes('withdraw')) return 'withdrawal';
  if (p.includes('login')) return 'login';
  if (p.includes('setting')) return 'settings';
  return 'verification';
}

export async function sendEmailVerificationOtp(email, purpose = 'Email Verification & Login') {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) throw new Error('Email address is required');
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  const response = await fetch('/api/auth/otp/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    body: JSON.stringify({ channel: 'email', target: cleanEmail, purpose: mapOtpPurpose(purpose) })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result?.success) throw new Error(result?.error || 'OTP email could not be delivered.');
  return { success: true, email: cleanEmail, message: `OTP verification code sent to ${cleanEmail}` };
}

export async function verifyEmailOtp(otp, email = '', purpose = 'verification') {
  const cleanOtp = String(otp || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !/^\d{4}$/.test(cleanOtp)) return { success: false, message: 'Invalid or expired OTP code' };
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  const response = await fetch('/api/auth/otp/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    body: JSON.stringify({ channel: 'email', target: cleanEmail, purpose: mapOtpPurpose(purpose), code: cleanOtp })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result?.success) return { success: false, message: result?.error || 'Invalid or expired OTP code' };
  return { success: true, message: 'Email verified successfully!' };
}

export async function verifyPasswordResetOtp(email, otp) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanOtp = String(otp || '').trim();
  if (!cleanEmail || !/^\d{4}$/.test(cleanOtp)) return { success: false, message: 'Invalid or expired OTP code.' };
  const response = await fetch('/api/auth/otp/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ channel: 'email', target: cleanEmail, purpose: 'password_reset', code: cleanOtp, peek: true })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result?.success) return { success: false, message: result?.error || 'Invalid or expired OTP code.' };
  return { success: true, message: 'OTP verified successfully.' };
}

export async function updateUserPasswordInDatabase(email, newPassword, otp) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanOtp = String(otp || '').trim();
  if (!cleanEmail || !newPassword || !/^\d{4}$/.test(cleanOtp)) {
    throw new Error('Email, 4-digit OTP, and password are required');
  }

  const response = await fetch('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: cleanEmail, otp: cleanOtp, newPassword })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result?.success) {
    throw new Error(result?.error || 'Could not update password.');
  }
  return result;
}



