import nodemailer from 'nodemailer';
import { supabase } from './supabaseClient';
import { buildEmailHtml } from './emailShell';

// Server-only routes import this module, so SMTP settings and delivery logs
// are read/written with the service-role client (bypasses RLS). Falls back to
// the public client when the service key is not configured.
let _adminClient: any = null;
function serverClient(): any {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  if (!key || !url) return supabase;
  if (!_adminClient) {
    try {
      const { createClient } = require('@supabase/supabase-js');
      _adminClient = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    } catch {
      return supabase;
    }
  }
  return _adminClient;
}

async function logDelivery(row: Record<string, any>) {
  try {
    // email_delivery_logs.status has a CHECK constraint allowing only
    // QUEUED/SENT/DELIVERED/FAILED/BOUNCED/COMPLAINT — lowercase values
    // were silently rejected, which is why the log table stayed empty.
    const normalized = { ...row, status: row.status ? String(row.status).toUpperCase() : row.status };
    await serverClient().from('email_delivery_logs').insert(normalized);
  } catch {
    // Logging must never break email sending.
  }
}


export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  fromEmail: string;
  fromName: string;
}

export const defaultEmailTriggers: Record<string, boolean> = {
  otp: true,
  welcome: true,
  deposit_requested: true,
  deposit_approved: true,
  deposit_rejected: true,
  daily_profit: true,
  withdrawal_requested: true,
  withdrawal_approved: true,
  withdrawal_rejected: true,
  referral_commission: true,
  kyc_approved: true,
  kyc_rejected: true,
  password_changed: true,
  lock_released: true,
  ticket_reply: true
};

export const defaultEmailTemplates: Record<string, { subject: string; heading: string; body: string }> = {
  otp: {
    subject: '[SR Investment] Security Verification Code',
    heading: 'Security Verification Code',
    body: 'Your one-time security code for {{purpose}} is:'
  },
  deposit_approved: {
    subject: '[SR Investment] Deposit Approved! {{currency}} {{amount}} Credited',
    heading: 'Deposit Confirmed & Activated',
    body: 'Your recent deposit has been verified and your {{plan_name}} investment portfolio contract is now running.'
  },
  withdrawal_approved: {
    subject: '[SR Investment] Payout Approved: {{currency}} {{amount}}',
    heading: 'Withdrawal Approved & Processed',
    body: 'Your payout request via {{gateway}} to account {{account}} has been successfully approved and completed.'
  },
  withdrawal_rejected: {
    subject: '[SR Investment] Withdrawal Request Update',
    heading: 'Withdrawal Request Declined',
    body: 'Your withdrawal request for {{currency}} {{amount}} could not be processed at this time. Reason: {{reason}}'
  },
  kyc_approved: {
    subject: '[SR Investment] Identity Verified (KYC Approved)',
    heading: 'Institutional KYC Approved',
    body: 'Congratulations! Your account identity documentation has been verified and approved. Full institutional withdrawal limits are now unlocked.'
  },
  kyc_rejected: {
    subject: '[SR Investment] KYC Verification Update',
    heading: 'KYC Resubmission Required',
    body: 'Your KYC submission requires revision. Note from review team: {{reason}}'
  },
  welcome: {
    subject: '[SR Investment] Welcome to SR Investment, {{name}}!',
    heading: 'Welcome Aboard!',
    body: 'Your SR Investment account has been created successfully. You can now deposit funds, activate an investment plan and track your daily profits in real time from your dashboard.'
  },
  deposit_requested: {
    subject: '[SR Investment] Deposit Received — Under Review: {{currency}} {{amount}}',
    heading: 'Deposit Submitted Successfully',
    body: 'We have received your deposit of {{currency}} {{amount}} via {{gateway}}. It is now pending admin verification. You will be notified as soon as it is approved and your investment becomes active.'
  },
  deposit_rejected: {
    subject: '[SR Investment] Deposit Update: {{currency}} {{amount}}',
    heading: 'Deposit Could Not Be Verified',
    body: 'Your deposit of {{currency}} {{amount}} could not be verified. Reason: {{reason}} Please check your payment details and submit again, or contact Live Support for help.'
  },
  daily_profit: {
    subject: '[SR Investment] Daily Profit Credited: +{{currency}} {{amount}}',
    heading: 'Daily Profit Credited!',
    body: 'Your active investment generated a daily profit of +{{currency}} {{amount}} at your plan rate of {{percent}}% monthly. Your total profit so far is {{currency}} {{total_profit}}.'
  },
  withdrawal_requested: {
    subject: '[SR Investment] Withdrawal Request Received: {{currency}} {{amount}}',
    heading: 'Withdrawal Request Submitted',
    body: 'Your withdrawal request for {{currency}} {{amount}} via {{gateway}} has been received and is pending admin review. You will be notified when it is processed.'
  },
  referral_commission: {
    subject: '[SR Investment] Referral Commission Earned: {{currency}} {{amount}}',
    heading: 'Referral Commission Earned!',
    body: 'You earned a Level {{level}} referral commission of {{currency}} {{amount}} ({{percent}}% of your partner\'s approved deposit). The commission is locked and becomes withdrawable on {{unlock_date}}.'
  },
  password_changed: {
    subject: '[SR Investment] Your Password Was Changed',
    heading: 'Password Changed Successfully',
    body: 'The password for your SR Investment account was just changed. If this was you, no further action is needed. If you did NOT make this change, please contact Live Support immediately to secure your account.'
  },
  lock_released: {
    subject: '[SR Investment] Investment Matured: {{currency}} {{amount}} Released',
    heading: 'Your Investment Has Matured!',
    body: 'Great news! Your lock period is complete and {{currency}} {{amount}} (your deposit plus its accrued profit) has been released to your withdrawable balance. You can withdraw it anytime or reinvest it into a new plan.'
  },
  ticket_reply: {
    subject: '[SR Investment] Support replied to your ticket: {{subject}}',
    heading: 'You Have a Support Reply',
    body: 'Our support team replied to your ticket "{{subject}}": {{message}} Sign in to your dashboard to read the full conversation and reply.'
  }
};

export function renderTemplate(templateStr: string, vars: Record<string, any>) {
  if (!templateStr) return '';
  let res = templateStr;
  for (const [key, val] of Object.entries(vars)) {
    res = res.replace(new RegExp(`{{${key}}}`, 'g'), String(val ?? ''));
  }
  return res;
}

export async function getEmailSettings() {
  let dbSettings: any = null;
  try {
    const { data } = await serverClient().from('system_settings').select('*').eq('id', 'global_config').maybeSingle();
    dbSettings = data;
  } catch (err) {
    console.warn('Failed to fetch system_settings for SMTP:', err);
  }

  let parsedFallback: any = {};
  if (dbSettings?.email_fallback_provider) {
    try {
      parsedFallback = JSON.parse(dbSettings.email_fallback_provider);
    } catch {}
  }

  const smtp: SmtpConfig = {
    host: dbSettings?.smtp_config?.host || parsedFallback.smtp_config?.host || dbSettings?.email_host || process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(dbSettings?.smtp_config?.port || parsedFallback.smtp_config?.port || dbSettings?.email_port || process.env.SMTP_PORT || 587),
    user: String(dbSettings?.smtp_config?.user || parsedFallback.smtp_config?.user || dbSettings?.email_from_email || process.env.SMTP_USER || '').trim(),
    pass: String(dbSettings?.smtp_config?.pass || parsedFallback.smtp_config?.pass || dbSettings?.email_provider_secret_name || process.env.SMTP_PASS || '').replace(/\s+/g, ''),
    fromEmail: dbSettings?.smtp_config?.fromEmail || parsedFallback.smtp_config?.fromEmail || dbSettings?.email_from_email || 'no-reply@srinvestment.com',
    fromName: dbSettings?.smtp_config?.fromName || parsedFallback.smtp_config?.fromName || dbSettings?.email_from_name || 'SR Investment'
  };

  const triggers = {
    ...defaultEmailTriggers,
    ...(parsedFallback.triggers || dbSettings?.email_triggers_config || {})
  };

  const templates = {
    ...defaultEmailTemplates,
    ...(parsedFallback.templates || dbSettings?.email_templates || {})
  };

  // Branding for the email layout: the site logo uploaded in the admin
  // panel, stored in system_settings.site_logo_url (usually a base64
  // data URI). Read server-side with the service-role client. The header
  // tagline and footer text are admin-editable settings too.
  const branding = {
    // Emails use their OWN logo when one is uploaded for them
    // (system_settings.email_logo_url); the site logo is the fallback.
    logoUrl: String(dbSettings?.email_logo_url || dbSettings?.site_logo_url || parsedFallback.site_logo_url || '').trim(),
    headerText: String(dbSettings?.email_header_text || '').trim(),
    footerText: String(dbSettings?.email_footer_text || '').trim()
  };

  const otpExpiryRaw = Number(dbSettings?.otp_expiry_minutes);
  const otpExpiryMinutes = Number.isFinite(otpExpiryRaw) && otpExpiryRaw >= 1 && otpExpiryRaw <= 30 ? Math.floor(otpExpiryRaw) : 2;

  return { smtp, triggers, templates, branding, otpExpiryMinutes };
}

export async function getSmtpConfig(): Promise<SmtpConfig> {
  const { smtp } = await getEmailSettings();
  return smtp;
}

// Per-user email preferences (profiles.email_preferences): the user
// chooses which categories of email they receive. A missing key means
// allowed; any lookup problem also allows (never lose an email to a
// preferences read failure). OTP/security codes are NOT gated here —
// they are always sent.
export async function recipientAllows(email: string, category: string): Promise<boolean> {
  try {
    const { data } = await serverClient()
      .from('profiles')
      .select('email_preferences')
      .eq('email', String(email || '').trim().toLowerCase())
      .maybeSingle();
    const prefs = (data as any)?.email_preferences || {};
    return prefs[category] !== false;
  } catch {
    return true;
  }
}

export function createMailerTransport(config: SmtpConfig) {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: config.user && config.pass ? {
      user: config.user,
      pass: config.pass
    } : undefined,
    tls: {
      rejectUnauthorized: false
    }
  });
}

const LOGO_CID = 'sr-site-logo@sr.investment';

// The stored site logo is usually a base64 data URI. Email clients
// (Gmail, Outlook) refuse to render data-URI images, so the logo is
// attached to the message as an inline CID image instead and the HTML
// references it — that renders everywhere. A hosted http(s) logo URL
// needs no attachment and is referenced directly.
export function logoAttachment(logoUrl: string) {
  if (!logoUrl) return null;
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/.exec(logoUrl);
  if (!match) return null;
  const ext = match[1].split('/')[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg');
  return {
    filename: `logo.${ext}`,
    content: Buffer.from(match[2], 'base64'),
    cid: LOGO_CID,
    contentDisposition: 'inline' as const
  };
}

export function baseTemplate(contentHtml: string, branding?: { logoUrl?: string; headerText?: string; footerText?: string }) {
  const logoUrl = String(branding?.logoUrl || '').trim();
  // Data-URI logos are attached and referenced by cid (email clients
  // refuse data URIs); hosted URLs are referenced directly. The shell
  // itself is shared with the admin live preview (lib/emailShell).
  const logoSrc = logoUrl ? (logoUrl.startsWith('data:') ? `cid:${LOGO_CID}` : logoUrl) : '';
  return buildEmailHtml({
    logoSrc,
    headerText: branding?.headerText || '',
    footerText: branding?.footerText || '',
    contentHtml
  });
}

export async function sendEmail({ to, subject, html, eventType = 'email' }: { to: string; subject: string; html: string; eventType?: string; }) {
  const { smtp: config, branding } = await getEmailSettings();

  if (!config.user || !config.pass) {
    // Log the attempt too: every send must leave a delivery-log row.
    await logDelivery({ recipient_email: to, subject, provider: 'gmail_smtp', status: 'failed', event_type: eventType, error_message: 'SMTP is not configured (missing username or app password in Admin > System Configuration).' });
    throw new Error('SMTP is not configured. Add SMTP user and app password in Admin > System Configuration before sending OTP emails.');
  }

  const transporter = createMailerTransport(config);
  const friendlyAuthError = (raw: string) =>
    new Error(`Gmail rejected the SMTP login. Enable 2-Step Verification and use a 16-character Google App Password (not your regular Gmail password). [Gmail said: ${raw}]`);
  try {
    await transporter.verify();
  } catch (error: any) {
    const message = String(error?.message || 'SMTP verification failed');
    await logDelivery({ recipient_email: to, subject, provider: 'gmail_smtp', status: 'failed', event_type: 'smtp_verify', error_message: message.slice(0, 1000) });
    if (message.includes('535') || /badcredentials|username and password not accepted/i.test(message)) {
      throw friendlyAuthError(message);
    }
    throw error;
  }
  try {
    const attachment = logoAttachment(branding.logoUrl);
    const info = await transporter.sendMail({
      from: `"${config.fromName}" <${config.fromEmail}>`,
      to,
      subject,
      html: baseTemplate(html, branding),
      attachments: attachment ? [attachment] : undefined
    });
    await logDelivery({ recipient_email: to, subject, provider: 'gmail_smtp', status: 'sent', event_type: eventType, message_id: info.messageId || null });
    return { success: true, messageId: info.messageId, response: info.response };
  } catch (error: any) {
    const message = String(error?.message || 'SMTP delivery failed');
    await logDelivery({ recipient_email: to, subject, provider: 'gmail_smtp', status: 'failed', event_type: eventType, error_message: message.slice(0, 1000) });
    if (message.includes('535') || /badcredentials|username and password not accepted/i.test(message)) {
      throw friendlyAuthError(message);
    }
    throw error;
  }
}

// 1. Email OTP
export async function sendOtpEmail(to: string, otp: string, purpose = 'Verification') {
  const { triggers, templates, otpExpiryMinutes } = await getEmailSettings();
  if (triggers.otp === false) {
    return { success: true, skipped: true, message: 'OTP email trigger disabled by admin' };
  }

  const tpl = templates.otp || defaultEmailTemplates.otp;
  const vars = { otp, purpose, email: to, expiry_minutes: otpExpiryMinutes };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);

  const html = `
    <h2 style="color: #ffffff; margin-top: 0;">${heading}</h2>
    <p>Hello,</p>
    <p>${bodyText}</p>
    <div class="otp-box">
      <div class="otp-code" title="Tap to select the code, then copy">${otp}</div>
      <div class="copy-btn">📋 Copy Code</div>
      <p class="copy-hint">Tap or click the code once — it selects itself — then choose <strong>Copy</strong> and paste it on the verification screen.</p>
    </div>
    <p style="font-size: 12px; color: #94a3b8;">
      ⏳ This security code is valid for <strong>${otpExpiryMinutes} minutes</strong>. If you did not request this code, please contact support immediately.
    </p>
  `;
  return sendEmail({ to, subject, html });
}

// Password-changed confirmation (sent by the reset route after a
// successful password update; trigger-gated like every other event).
export async function sendPasswordChangedEmail(to: string, name = '') {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.password_changed === false) {
    return { success: true, skipped: true, message: 'Password changed email trigger disabled by admin' };
  }
  if (!(await recipientAllows(to, 'account'))) {
    return { success: true, skipped: true, message: 'User disabled password changed emails in their profile preferences' };
  }
  const tpl = templates.password_changed || defaultEmailTemplates.password_changed;
  const when = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const vars = { name: name || 'Investor', email: to, date: when };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);
  const html = `
    <h2 style="color: #ffffff; margin-top: 0;">${heading}</h2>
    <p>Hello ${vars.name},</p>
    <p>${bodyText}</p>
    <div class="info-card">
      <div class="info-row"><span style="color:#94a3b8;">Account</span><span>${to}</span></div>
      <div class="info-row"><span style="color:#94a3b8;">Changed at</span><span>${when} (Dhaka)</span></div>
    </div>
  `;
  return sendEmail({ to, subject, html, eventType: 'password_changed' });
}

// Lock released / investment matured (queued by the DB release
// functions and dispatched via /api/cron/email-queue).
export async function sendLockReleasedEmail({ to, name, amount, currency = 'USD' }: { to: string; name?: string; amount: number; currency?: string; }) {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.lock_released === false) {
    return { success: true, skipped: true, message: 'Lock released email trigger disabled by admin' };
  }
  if (!(await recipientAllows(to, 'investment'))) {
    return { success: true, skipped: true, message: 'User disabled investment maturity emails in their profile preferences' };
  }
  const tpl = templates.lock_released || defaultEmailTemplates.lock_released;
  const vars = { name: name || 'Investor', email: to, amount, currency, date: new Date().toLocaleDateString('en-GB') };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);
  const html = `
    <h2 style="color: #ffffff; margin-top: 0;">${heading}</h2>
    <p>Hello ${vars.name},</p>
    <p>${bodyText}</p>
    <div class="info-card">
      <div class="info-row"><span style="color:#94a3b8;">Released to withdrawable</span><span><strong>${currency} ${amount}</strong></span></div>
    </div>
  `;
  return sendEmail({ to, subject, html, eventType: 'lock_released' });
}

// 2. Deposit Approved
export async function sendDepositApprovedEmail({
  to,
  name,
  amount,
  currency = 'USD',
  planName = 'Active Investment',
  orderId
}: {
  to: string;
  name?: string;
  amount: number;
  currency?: string;
  planName?: string;
  orderId?: string | number;
}) {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.deposit_approved === false) {
    return { success: true, skipped: true, message: 'Deposit approval email disabled by admin' };
  }
  if (!(await recipientAllows(to, 'deposit'))) {
    return { success: true, skipped: true, message: 'User disabled deposit emails in their profile preferences' };
  }

  const tpl = templates.deposit_approved || defaultEmailTemplates.deposit_approved;
  const vars = { name: name || 'Investor', amount, currency, plan_name: planName, order_id: orderId || '', date: new Date().toLocaleDateString() };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);

  const html = `
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
      <h2 style="color: #ffffff; margin: 0;">${heading}</h2>
      <span class="badge-approved">Approved</span>
    </div>
    <p>Dear <strong>${name || 'Investor'}</strong>,</p>
    <p>${bodyText}</p>
    <div class="info-card">
      <div class="info-row"><span>Amount Credited:</span><strong style="color: #34d399;">${currency} ${amount}</strong></div>
      <div class="info-row"><span>Plan Activated:</span><strong>${planName}</strong></div>
      ${orderId ? `<div class="info-row"><span>Order Reference:</span><strong>#${orderId}</strong></div>` : ''}
      <div class="info-row"><span>Approval Date:</span><span>${new Date().toLocaleDateString()}</span></div>
    </div>
    <p>Your capital is active and earning daily returns. You can monitor your contracts on your investor dashboard.</p>
  `;
  return sendEmail({ to, subject, html });
}

// 3. Withdrawal Approved
export async function sendWithdrawalApprovedEmail({
  to,
  name,
  amount,
  currency = 'USD',
  gateway = 'Payout Gateway',
  account,
  reference
}: {
  to: string;
  name?: string;
  amount: number;
  currency?: string;
  gateway?: string;
  account?: string;
  reference?: string;
}) {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.withdrawal_approved === false) {
    return { success: true, skipped: true, message: 'Withdrawal approval email disabled by admin' };
  }
  if (!(await recipientAllows(to, 'withdraw'))) {
    return { success: true, skipped: true, message: 'User disabled withdrawal emails in their profile preferences' };
  }

  const tpl = templates.withdrawal_approved || defaultEmailTemplates.withdrawal_approved;
  const vars = { name: name || 'Investor', amount, currency, gateway, account: account || '', reference: reference || '', date: new Date().toLocaleString() };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);

  const html = `
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
      <h2 style="color: #ffffff; margin: 0;">${heading}</h2>
      <span class="badge-approved">Paid</span>
    </div>
    <p>Dear <strong>${name || 'Investor'}</strong>,</p>
    <p>${bodyText}</p>
    <div class="info-card">
      <div class="info-row"><span>Amount Paid:</span><strong style="color: #fbbf24;">${currency} ${amount}</strong></div>
      <div class="info-row"><span>Payout Method:</span><strong>${gateway}</strong></div>
      <div class="info-row"><span>Destination Account:</span><strong>${account || 'Verified Account'}</strong></div>
      ${reference ? `<div class="info-row"><span>Payout Reference:</span><strong style="color: #38bdf8;">${reference}</strong></div>` : ''}
      <div class="info-row"><span>Processed Date:</span><span>${new Date().toLocaleString()}</span></div>
    </div>
    <p>Please check your receiving wallet or bank account. Thank you for investing with us.</p>
  `;
  return sendEmail({ to, subject, html });
}

// 4. Withdrawal Rejected
export async function sendWithdrawalRejectedEmail({
  to,
  name,
  amount,
  currency = 'USD',
  reason
}: {
  to: string;
  name?: string;
  amount: number;
  currency?: string;
  reason?: string;
}) {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.withdrawal_rejected === false) {
    return { success: true, skipped: true, message: 'Withdrawal rejection email disabled by admin' };
  }
  if (!(await recipientAllows(to, 'withdraw'))) {
    return { success: true, skipped: true, message: 'User disabled withdrawal emails in their profile preferences' };
  }

  const tpl = templates.withdrawal_rejected || defaultEmailTemplates.withdrawal_rejected;
  const vars = { name: name || 'Investor', amount, currency, reason: reason || '', date: new Date().toLocaleDateString() };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);

  const html = `
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
      <h2 style="color: #ffffff; margin: 0;">${heading}</h2>
      <span class="badge-rejected">Declined</span>
    </div>
    <p>Dear <strong>${name || 'Investor'}</strong>,</p>
    <p>${bodyText}</p>
    <div class="info-card">
      <div class="info-row"><span>Reason / Note:</span><strong style="color: #fb7185;">${reason || 'Details could not be verified'}</strong></div>
      <div class="info-row"><span>Action Taken:</span><span>Funds returned to withdrawable balance</span></div>
    </div>
    <p>You may submit a revised request anytime or contact Live Support for assistance.</p>
  `;
  return sendEmail({ to, subject, html });
}

// 5. KYC Approved
export async function sendKycApprovedEmail({ to, name }: { to: string; name?: string; }) {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.kyc_approved === false) {
    return { success: true, skipped: true, message: 'KYC approval email disabled by admin' };
  }
  if (!(await recipientAllows(to, 'account'))) {
    return { success: true, skipped: true, message: 'User disabled account emails in their profile preferences' };
  }

  const tpl = templates.kyc_approved || defaultEmailTemplates.kyc_approved;
  const vars = { name: name || 'Investor', date: new Date().toLocaleDateString() };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);

  const html = `
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
      <h2 style="color: #ffffff; margin: 0;">${heading}</h2>
      <span class="badge-approved">Approved</span>
    </div>
    <p>Dear <strong>${name || 'Investor'}</strong>,</p>
    <p>${bodyText}</p>
    <div class="info-card">
      <div class="info-row"><span>KYC Status:</span><strong style="color: #34d399;">APPROVED</strong></div>
      <div class="info-row"><span>Account Limits:</span><strong>Full Limits Unlocked</strong></div>
    </div>
    <p>All institutional withdrawal limits and portfolio tools are now active on your account.</p>
  `;
  return sendEmail({ to, subject, html });
}

// KYC Rejected (template existed but had no sender — now wired).
export async function sendKycRejectedEmail({ to, name, reason }: { to: string; name?: string; reason?: string; }) {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.kyc_rejected === false) {
    return { success: true, skipped: true, message: 'KYC rejection email disabled by admin' };
  }
  if (!(await recipientAllows(to, 'account'))) {
    return { success: true, skipped: true, message: 'User disabled account emails in their profile preferences' };
  }
  const tpl = templates.kyc_rejected || defaultEmailTemplates.kyc_rejected;
  const vars = { name: name || 'Investor', reason: reason || 'Document incomplete or not clear', date: new Date().toLocaleDateString() };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);
  const html = `
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
      <h2 style="color: #ffffff; margin: 0;">${heading}</h2>
      <span class="badge-rejected">Action Needed</span>
    </div>
    <p>Dear <strong>${name || 'Investor'}</strong>,</p>
    <p>${bodyText}</p>
    <p>Please sign in, update your documents from the KYC section, and resubmit for review.</p>
  `;
  return sendEmail({ to, subject, html, eventType: 'kyc_rejected' });
}

// Support ticket reply (sent when an admin replies to a user's ticket).
export async function sendTicketReplyEmail({ to, name, subject: ticketSubject, message }: { to: string; name?: string; subject?: string; message?: string; }) {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.ticket_reply === false) {
    return { success: true, skipped: true, message: 'Ticket reply email disabled by admin' };
  }
  if (!(await recipientAllows(to, 'support'))) {
    return { success: true, skipped: true, message: 'User disabled support emails in their profile preferences' };
  }
  const tpl = templates.ticket_reply || defaultEmailTemplates.ticket_reply;
  const esc = (s: string) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const vars = { name: name || 'Investor', subject: ticketSubject || 'Your support ticket', message: esc(message || '').slice(0, 500), email: to };
  const subject = renderTemplate(tpl.subject, { ...vars, message: '' });
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);
  const html = `
    <h2 style="color: #ffffff; margin-top: 0;">${heading}</h2>
    <p>Hello ${vars.name},</p>
    <p>${bodyText}</p>
  `;
  return sendEmail({ to, subject, html, eventType: 'ticket_reply' });
}

// 6. Welcome (new account)
export async function sendWelcomeEmail({ to, name }: { to: string; name?: string; }) {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.welcome === false) {
    return { success: true, skipped: true, message: 'Welcome email disabled by admin' };
  }
  if (!(await recipientAllows(to, 'account'))) {
    return { success: true, skipped: true, message: 'User disabled account emails in their profile preferences' };
  }
  const tpl = templates.welcome || defaultEmailTemplates.welcome;
  const vars = { name: name || 'Investor', email: to, date: new Date().toLocaleDateString() };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);
  const html = `
    <h2 style="color: #ffffff; margin-top: 0;">${heading}</h2>
    <p>Dear <strong>${name || 'Investor'}</strong>,</p>
    <p>${bodyText}</p>
    <div class="info-card">
      <div class="info-row"><span>Account Email:</span><strong>${to}</strong></div>
      <div class="info-row"><span>Account Status:</span><strong style="color: #34d399;">Active</strong></div>
      <div class="info-row"><span>Registered On:</span><span>${new Date().toLocaleDateString()}</span></div>
    </div>
    <p>If you did not create this account, please contact Live Support immediately.</p>
  `;
  return sendEmail({ to, subject, html, eventType: 'welcome' });
}

// 7. Deposit Requested (user submitted, pending review)
export async function sendDepositRequestedEmail({ to, name, amount, currency = 'USD', gateway, orderId }: { to: string; name?: string; amount: number; currency?: string; gateway?: string; orderId?: string | number; }) {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.deposit_requested === false) {
    return { success: true, skipped: true, message: 'Deposit requested email disabled by admin' };
  }
  if (!(await recipientAllows(to, 'deposit'))) {
    return { success: true, skipped: true, message: 'User disabled deposit emails in their profile preferences' };
  }
  const tpl = templates.deposit_requested || defaultEmailTemplates.deposit_requested;
  const vars = { name: name || 'Investor', amount, currency, gateway: gateway || 'Payment Gateway', order_id: orderId || '', date: new Date().toLocaleString() };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);
  const html = `
    <h2 style="color: #ffffff; margin-top: 0;">${heading}</h2>
    <p>Dear <strong>${name || 'Investor'}</strong>,</p>
    <p>${bodyText}</p>
    <div class="info-card">
      <div class="info-row"><span>Amount:</span><strong style="color: #fbbf24;">${currency} ${amount}</strong></div>
      <div class="info-row"><span>Method:</span><strong>${gateway || 'Payment Gateway'}</strong></div>
      ${orderId ? `<div class="info-row"><span>Order Reference:</span><strong>#${orderId}</strong></div>` : ''}
      <div class="info-row"><span>Status:</span><strong style="color: #fbbf24;">Pending Review</strong></div>
    </div>
  `;
  return sendEmail({ to, subject, html, eventType: 'deposit_requested' });
}

// 8. Deposit Rejected
export async function sendDepositRejectedEmail({ to, name, amount, currency = 'USD', reason, orderId }: { to: string; name?: string; amount: number; currency?: string; reason?: string; orderId?: string | number; }) {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.deposit_rejected === false) {
    return { success: true, skipped: true, message: 'Deposit rejected email disabled by admin' };
  }
  if (!(await recipientAllows(to, 'deposit'))) {
    return { success: true, skipped: true, message: 'User disabled deposit emails in their profile preferences' };
  }
  const tpl = templates.deposit_rejected || defaultEmailTemplates.deposit_rejected;
  const vars = { name: name || 'Investor', amount, currency, reason: reason || '', order_id: orderId || '', date: new Date().toLocaleDateString() };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);
  const html = `
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
      <h2 style="color: #ffffff; margin: 0;">${heading}</h2>
      <span class="badge-rejected">Rejected</span>
    </div>
    <p>Dear <strong>${name || 'Investor'}</strong>,</p>
    <p>${bodyText}</p>
    <div class="info-card">
      <div class="info-row"><span>Amount:</span><strong>${currency} ${amount}</strong></div>
      ${orderId ? `<div class="info-row"><span>Order Reference:</span><strong>#${orderId}</strong></div>` : ''}
      <div class="info-row"><span>Reason / Note:</span><strong style="color: #fb7185;">${reason || 'Details could not be verified'}</strong></div>
    </div>
  `;
  return sendEmail({ to, subject, html, eventType: 'deposit_rejected' });
}

// 9. Daily Profit Credited
export async function sendDailyProfitEmail({ to, name, amount, currency = 'USD', percent, totalProfit }: { to: string; name?: string; amount: number; currency?: string; percent?: number; totalProfit?: number; }) {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.daily_profit === false) {
    return { success: true, skipped: true, message: 'Daily profit email disabled by admin' };
  }
  if (!(await recipientAllows(to, 'investment'))) {
    return { success: true, skipped: true, message: 'User disabled investment emails in their profile preferences' };
  }
  const tpl = templates.daily_profit || defaultEmailTemplates.daily_profit;
  const vars = { name: name || 'Investor', amount, currency, percent: percent ?? '', total_profit: totalProfit ?? '', date: new Date().toLocaleDateString() };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);
  const html = `
    <h2 style="color: #ffffff; margin-top: 0;">${heading}</h2>
    <p>Dear <strong>${name || 'Investor'}</strong>,</p>
    <p>${bodyText}</p>
    <div class="info-card">
      <div class="info-row"><span>Daily Profit:</span><strong style="color: #34d399;">+${currency} ${amount}</strong></div>
      ${percent !== undefined ? `<div class="info-row"><span>Plan Rate:</span><strong>${percent}% / month</strong></div>` : ''}
      ${totalProfit !== undefined ? `<div class="info-row"><span>Total Profit So Far:</span><strong>${currency} ${totalProfit}</strong></div>` : ''}
    </div>
  `;
  return sendEmail({ to, subject, html, eventType: 'daily_profit' });
}

// 10. Withdrawal Requested (user submitted, pending review)
export async function sendWithdrawalRequestedEmail({ to, name, amount, currency = 'USD', gateway, account }: { to: string; name?: string; amount: number; currency?: string; gateway?: string; account?: string; }) {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.withdrawal_requested === false) {
    return { success: true, skipped: true, message: 'Withdrawal requested email disabled by admin' };
  }
  if (!(await recipientAllows(to, 'withdraw'))) {
    return { success: true, skipped: true, message: 'User disabled withdrawal emails in their profile preferences' };
  }
  const tpl = templates.withdrawal_requested || defaultEmailTemplates.withdrawal_requested;
  const vars = { name: name || 'Investor', amount, currency, gateway: gateway || 'Payout Gateway', account: account || '', date: new Date().toLocaleString() };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);
  const html = `
    <h2 style="color: #ffffff; margin-top: 0;">${heading}</h2>
    <p>Dear <strong>${name || 'Investor'}</strong>,</p>
    <p>${bodyText}</p>
    <div class="info-card">
      <div class="info-row"><span>Amount:</span><strong style="color: #fbbf24;">${currency} ${amount}</strong></div>
      <div class="info-row"><span>Method:</span><strong>${gateway || 'Payout Gateway'}</strong></div>
      <div class="info-row"><span>Status:</span><strong style="color: #fbbf24;">Pending Review</strong></div>
    </div>
  `;
  return sendEmail({ to, subject, html, eventType: 'withdrawal_requested' });
}

// 11. Referral Commission Earned
export async function sendReferralCommissionEmail({ to, name, amount, currency = 'USD', level, percent, unlockDate }: { to: string; name?: string; amount: number; currency?: string; level?: number; percent?: number; unlockDate?: string; }) {
  const { triggers, templates } = await getEmailSettings();
  if (triggers.referral_commission === false) {
    return { success: true, skipped: true, message: 'Referral commission email disabled by admin' };
  }
  if (!(await recipientAllows(to, 'referral'))) {
    return { success: true, skipped: true, message: 'User disabled referral emails in their profile preferences' };
  }
  const tpl = templates.referral_commission || defaultEmailTemplates.referral_commission;
  const vars = { name: name || 'Investor', amount, currency, level: level ?? 1, percent: percent ?? '', unlock_date: unlockDate || '', date: new Date().toLocaleDateString() };
  const subject = renderTemplate(tpl.subject, vars);
  const heading = renderTemplate(tpl.heading, vars);
  const bodyText = renderTemplate(tpl.body, vars);
  const html = `
    <h2 style="color: #ffffff; margin-top: 0;">${heading}</h2>
    <p>Dear <strong>${name || 'Investor'}</strong>,</p>
    <p>${bodyText}</p>
    <div class="info-card">
      <div class="info-row"><span>Commission:</span><strong style="color: #34d399;">+${currency} ${amount}</strong></div>
      ${level !== undefined ? `<div class="info-row"><span>Network Level:</span><strong>Level ${level}</strong></div>` : ''}
      ${percent !== undefined ? `<div class="info-row"><span>Rate Applied:</span><strong>${percent}%</strong></div>` : ''}
      ${unlockDate ? `<div class="info-row"><span>Unlock Date:</span><strong>${unlockDate}</strong></div>` : ''}
    </div>
  `;
  return sendEmail({ to, subject, html, eventType: 'referral_commission' });
}
