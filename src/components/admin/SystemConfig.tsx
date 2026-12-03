// @ts-nocheck
import React, { useState, useEffect } from 'react';
import { Settings, Save, CheckCircle } from 'lucide-react';
import { defaultSettings, sendEmailVerificationOtp, dispatchApprovalEmail } from '../../services/api';
import { buildEmailHtml, DEFAULT_EMAIL_FOOTER_TEXT } from '../../lib/emailShell';
import { processFaviconImage, faviconPreviewSrc } from '../../lib/favicon';
import { notifySuccess, notifyWarning, notifyError } from '../../lib/notify';
import { inAppPrompt } from '../InAppPrompt';

export const GLOBAL_SMS_PROVIDERS = [
  { id: 'vonage', name: 'Vonage / Nexmo (Global Enterprise)' },
  { id: 'twilio', name: 'Twilio (Global SMS & Verify)' },
  { id: 'messagebird', name: 'MessageBird (Bird.com Global)' },
  { id: 'infobip', name: 'Infobip Global Omnichannel' },
  { id: 'plivo', name: 'Plivo Global Messaging' },
  { id: 'sinch', name: 'Sinch Enterprise SMS' },
  { id: 'telnyx', name: 'Telnyx Next-Gen Global SMS' },
  { id: 'clickatell', name: 'Clickatell Chat Commerce' },
  { id: 'bandwidth', name: 'Bandwidth Communications' },
  { id: 'textlocal', name: 'Textlocal Global & UK/India' },
  { id: 'routee', name: 'Routee Global Cloud Comm' },
  { id: 'telesign', name: 'TeleSign Mobile Identity & SMS' },
  { id: 'mitto', name: 'Mitto Global SMS Routing' },
  { id: 'kaleyra', name: 'Kaleyra (Tata Comm Global)' },
  { id: 'cmcom', name: 'CM.com Global Messaging' },
  { id: 'bulksms', name: 'BulkSMS International Gateway' },
  { id: 'tyntec', name: 'Tyntec Global Mobile Gateway' },
  { id: 'retarus', name: 'Retarus Enterprise Messaging' },
  { id: 'gatewayapi', name: 'GatewayAPI European & Global' },
  { id: 'sendinblue', name: 'Brevo / Sendinblue Transactional SMS' },
  { id: 'mailjet', name: 'Mailjet by Sinch SMS API' },
  { id: 'amazon_sns', name: 'Amazon Web Services (AWS) SNS' },
  { id: 'azure_comm', name: 'Microsoft Azure Communication Services' },
  { id: 'google_firebase', name: 'Firebase SMS Authentication / Cloud' },
  { id: 'bandwidth_global', name: 'Bandwidth Global Voice & SMS' },
  { id: 'clicksend', name: 'ClickSend Global Messaging' },
  { id: 'burstsms', name: 'Burst SMS / Whispir Global' },
  { id: 'textmagic', name: 'TextMagic Business SMS' },
  { id: 'broadnet', name: 'BroadNet International Gateway' },
  { id: 'cequens', name: 'Cequens MEA & Global SMS' },
  { id: 'unifonic', name: 'Unifonic Customer Engagement' },
  { id: 'silverstreet', name: 'Silverstreet Global Mobile Solutions' },
  { id: 'soprano', name: 'Soprano Design Mobile Enterprise' },
  { id: 'linkmobility', name: 'LINK Mobility Global Gateway' },
  { id: 'textanywhere', name: 'TextAnywhere Business Gateway' },
  { id: 'smsapi', name: 'SMSAPI Global European Gateway' },
  { id: 'messagemedia', name: 'MessageMedia Sinch Business SMS' },
  { id: 'tatacomm', name: 'Tata Communications Global SMS' },
  { id: 'montnets', name: 'Montnets International Gateway' },
  { id: 'smstrade', name: 'SMSTrade High-Performance Gateway' },
  { id: 'sipgate', name: 'Sipgate Transactional Cloud SMS' },
  { id: 'skebby', name: 'Skebby Enterprise SMS' },
  { id: 'smsfactor', name: 'SMSFactor European Platform' },
  { id: 'apifonica', name: 'Apifonica Cloud Communications' },
  { id: 'zenvia', name: 'Zenvia Latin America & Global' },
  { id: 'movile', name: 'Movile Latin America Messaging' },
  { id: 'orange_api', name: 'Orange Developer Global SMS API' },
  { id: 'vodafone_api', name: 'Vodafone Business Messaging Gateway' },
  { id: 'dialogic', name: 'Dialogic Enterprise Cloud Gateway' },
  { id: 'route_mobile', name: 'Route Mobile Global Gateway' },
  { id: 'gupshup', name: 'Gupshup Global Conversational SMS' },
  { id: 'vibes', name: 'Vibes Mobile Engagement Platform' },
  { id: 'aircall', name: 'Aircall Business Messaging' },
  { id: 'fast2sms', name: 'Fast2SMS International Gateway' },
  { id: 'laaffic', name: 'Laaffic SMS / OTP Gateway' }
];

export default function SystemConfig({ settings = defaultSettings, onSaveSettings }: any) {
  const [siteLogoUrl, setSiteLogoUrl] = useState(settings?.site_logo_url || '');
  const [faviconUrl, setFaviconUrl] = useState(settings?.favicon_url || '');
  const [faviconBusy, setFaviconBusy] = useState(false);
  const [sessionDays, setSessionDays] = useState(settings?.session_duration_days ?? 30);
  const [baseCurrency, setBaseCurrency] = useState(settings?.base_currency || 'USD');
  const [rates, setRates] = useState(settings?.exchange_rates || { USD: 1, BDT: 121.5, MYR: 4.7, EUR: 0.92 });
  
  // Separate SMTP and 50+ International SMS Gateways
  const [smtp, setSmtp] = useState(settings?.smtp_config || {
    host: settings?.email_host || 'smtp.gmail.com',
    port: settings?.email_port || 587,
    user: settings?.email_from_email || '',
    pass: settings?.email_provider_secret_name || '',
    fromEmail: settings?.email_from_email || 'no-reply@srinvestment.com',
    fromName: settings?.email_from_name || 'SR INVESTMENT'
  });

  const [smsIntl, setSmsIntl] = useState(settings?.sms_intl_config || {
    provider: settings?.sms_provider || 'laaffic',
    enabled: false,
    baseUrl: '',
    apiKey: '',
    apiSecret: '',
    senderId: settings?.sms_sender_id || 'SRGlobal'
  });

  const [otpExpiry, setOtpExpiry] = useState(settings?.otp_expiry_minutes ?? 2);
  const [emailHeaderText, setEmailHeaderText] = useState(settings?.email_header_text || '');
  const [emailFooterText, setEmailFooterText] = useState(settings?.email_footer_text || '');
  const [emailLogoUrl, setEmailLogoUrl] = useState(settings?.email_logo_url || '');

  const [emailTriggers, setEmailTriggers] = useState(() => ({
    otp: true,
    welcome: true,
    password_changed: true,
    lock_released: true,
    ticket_reply: true,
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
    ...(settings?.email_triggers_config || {})
  }));

  const [emailTemplates, setEmailTemplates] = useState(() => ({
    otp: {
      subject: '[SR Investment] Your Security Verification Code: {{otp}}',
      heading: 'Security Verification Code',
      body: 'Your one-time security code for {{purpose}} is:'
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
    deposit_approved: {
      subject: '[SR Investment] Deposit Approved! {{currency}} {{amount}} Credited',
      heading: 'Deposit Confirmed & Activated',
      body: 'Your recent deposit has been verified and your {{plan_name}} investment portfolio contract is now running.'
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
    referral_commission: {
      subject: '[SR Investment] Referral Commission Earned: {{currency}} {{amount}}',
      heading: 'Referral Commission Earned!',
      body: "You earned a Level {{level}} referral commission of {{currency}} {{amount}} ({{percent}}% of your partner's approved deposit). The commission is locked and becomes withdrawable on {{unlock_date}}."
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
    },
    ...(settings?.email_templates || {})
  }));

  const [activeTpl, setActiveTpl] = useState('otp');

  const [toggles, setToggles] = useState({
    registration_enabled: settings?.registration_enabled ?? true,
    deposit_enabled: settings?.deposit_enabled ?? true,
    withdrawal_enabled: settings?.withdrawal_enabled ?? true,
    reinvestment_enabled: settings?.reinvestment_enabled ?? true,
    referral_enabled: settings?.referral_enabled ?? true,
    require_email_verification: settings?.require_email_verification ?? false,
    require_phone_verification: settings?.require_phone_verification ?? false,
    lock_policy_enabled: settings?.lock_policy_enabled ?? true
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (settings) {
      setSiteLogoUrl(settings?.site_logo_url || '');
      setFaviconUrl(settings?.favicon_url || '');
      setSessionDays(settings?.session_duration_days ?? 30);
      setBaseCurrency(settings?.base_currency || 'USD');
      setRates(settings?.exchange_rates || { USD: 1, BDT: 121.5, MYR: 4.7, EUR: 0.92 });
      if (settings?.smtp_config) setSmtp(settings?.smtp_config);
      if (settings?.sms_intl_config) setSmsIntl(settings?.sms_intl_config);
      setOtpExpiry(settings?.otp_expiry_minutes ?? 2);
      setEmailHeaderText(settings?.email_header_text || '');
      setEmailFooterText(settings?.email_footer_text || '');
      setEmailLogoUrl(settings?.email_logo_url || '');
      if (settings?.email_triggers_config) setEmailTriggers((prev) => ({ ...prev, ...settings.email_triggers_config }));
      if (settings?.email_templates) setEmailTemplates((prev) => ({ ...prev, ...settings.email_templates }));
      setToggles((previous) => ({ ...previous, ...Object.fromEntries(Object.keys(previous).map((key) => [key, settings[key] ?? previous[key]])) }));
    }
  }, [settings]);

  const commitSection = async (sectionName: string, payload: any) => {
    // The success notice may only appear AFTER the database write resolves.
    // The previous version fired onSaveSettings without awaiting it and
    // showed "Saved!" unconditionally — so a rejected write (for example an
    // older cached app version whose save the tightened database rules now
    // refuse) looked exactly like a successful save while nothing persisted.
    try {
      await onSaveSettings({
        session_duration_days: sessionDays,
        base_currency: baseCurrency,
        exchange_rates: rates,
        supported_currencies: Object.keys(rates),
        currency_converter_enabled: true,
        smtp_config: smtp,
        sms_intl_config: smsIntl,
        email_triggers_config: emailTriggers,
        email_templates: emailTemplates,
        email_provider: 'smtp',
        email_host: smtp.host,
        email_port: smtp.port,
        email_from_name: smtp.fromName,
        email_from_email: smtp.fromEmail || smtp.user,
        email_provider_secret_name: smtp.pass,
        sms_provider: smsIntl.provider,
        sms_sender_id: smsIntl.senderId,
        sms_provider_secret_name: smsIntl.apiKey + ':' + smsIntl.apiSecret,
        ...toggles,
        ...payload
      });
    } catch (e: any) {
      notifyError('Save failed', (e?.message || 'The settings could not be saved to the database.') + ' Nothing was changed — please try again.');
      return;
    }
    setSaved(true);
    notifySuccess('Saved!', String(sectionName) + ' updated successfully in database.');
    setTimeout(() => setSaved(false), 2000);
  };

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();
    commitSection('All Platform Settings', {});
  };

  // Everything the Email Templates & Triggers manager saves, in one
  // bundle so any of its Save buttons persists all of it.
  const emailBundle = () => ({
    email_triggers_config: emailTriggers,
    email_templates: emailTemplates,
    otp_expiry_minutes: Math.max(1, Math.min(30, Number(otpExpiry) || 2)),
    email_header_text: emailHeaderText,
    email_footer_text: emailFooterText,
    email_logo_url: emailLogoUrl
  });

  // Live preview: renders the ACTIVE template through the very same
  // shell the mailer sends (lib/emailShell), with sample values in the
  // dynamic tags — logo, header tagline and footer included.
  const sampleVars: Record<string, any> = {
    name: 'Rahim Uddin', amount: '200', currency: '$', otp: '1234',
    plan_name: 'Starter Plan', gateway: 'USDT (TRC-20)',
    account: 'TJy5aWcBUHhBxG88qaqL1G4FXpMb2nYUCK', reference: 'TXID-9F42K',
    reason: 'Document photo was unclear',
    date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    level: '1', percent: '15', total_profit: '25.50', unlock_date: '07 Jan 2027',
    purpose: 'Password Reset',
    expiry_minutes: Math.max(1, Math.min(30, Number(otpExpiry) || 2))
  };
  const renderSample = (s: string) => String(s || '').replace(/\{\{(\w+)\}\}/g, (_m, k) => String(sampleVars[k] ?? ''));
  const previewSubject = renderSample(emailTemplates[activeTpl]?.subject || '');
  const previewHeading = renderSample(emailTemplates[activeTpl]?.heading || '');
  const previewBody = renderSample(emailTemplates[activeTpl]?.body || '');
  const previewContent = activeTpl === 'otp'
    ? `<h2 style="color:#ffffff;margin-top:0;">${previewHeading}</h2><p>Hello,</p><p>${previewBody}</p><div class="otp-box"><div class="otp-code">1234</div><div class="copy-btn">📋 Copy Code</div><p class="copy-hint">Tap or click the code once — it selects itself — then choose <strong>Copy</strong> and paste it on the verification screen.</p></div><p style="font-size:12px;color:#94a3b8;">⏳ This security code is valid for <strong>${sampleVars.expiry_minutes} minutes</strong>. If you did not request this code, please contact support immediately.</p>`
    : `<h2 style="color:#ffffff;margin-top:0;">${previewHeading}</h2><p>Hello,</p><p>${previewBody}</p>`;
  // Preview branding matches the mailer: the email logo wins, the site
  // logo is the fallback. A tiny script is injected into the PREVIEW
  // ONLY so clicking the OTP code / Copy chip actually copies (real
  // inboxes block scripts — there the code is tap-to-select). The
  // script posts the code up to this page, which writes the clipboard.
  const previewHtml = buildEmailHtml({ logoSrc: emailLogoUrl || siteLogoUrl, headerText: emailHeaderText, footerText: emailFooterText, contentHtml: previewContent })
    .replace('</body>', `<script>
      document.addEventListener('click', function (e) {
        var box = e.target.closest('.otp-box'); if (!box) return;
        var codeEl = box.querySelector('.otp-code'); if (!codeEl) return;
        var chip = box.querySelector('.copy-btn');
        if (chip) { chip.textContent = '✓ Copied!'; setTimeout(function () { chip.textContent = '📋 Copy Code'; }, 2000); }
        parent.postMessage({ type: 'sr-copy-code', code: codeEl.textContent.trim() }, '*');
      });
    </script></body>`);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e?.data?.type === 'sr-copy-code' && e.data.code) {
        navigator.clipboard?.writeText(String(e.data.code))
          .then(() => notifySuccess('Copied!', `Code ${e.data.code} copied to clipboard.`))
          .catch(() => notifyError('Copy Failed', 'Your browser blocked clipboard access.'));
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  return (
    <div className='bg-[#071738] border border-[#173b7d] rounded-2xl p-5 shadow-xl space-y-5'>
      <div className='flex justify-between items-center pb-3 border-b border-[#173b7d]'>
        <div className='flex items-center space-x-2'>
          <Settings className='w-5 h-5 text-amber-400' />
          <h3 className='font-black text-white text-base'>Platform System Settings</h3>
        </div>
        {saved && (
          <span className='flex items-center space-x-1 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold'>
            <CheckCircle className='w-3.5 h-3.5' />
            <span>Updated Successfully!</span>
          </span>
        )}
      </div>

      <form onSubmit={handleSaveAll} className='space-y-4 text-xs'>
        {/* Top row: Logo | Favicon | Login Session — three columns on
            wide screens, stacked on mobile. (The minimum deposit is no
            longer a setting: it follows the smallest plan in the Plan
            Manager.) */}
        <div className='grid gap-4 lg:grid-cols-2 xl:grid-cols-3 items-start'>
        {/* Branding: site logo shown in the mobile/desktop headers and nav drawer */}
        <div className='bg-[#030a1a] p-4 rounded-xl border border-amber-400/30 space-y-3'>
          <div className='flex flex-wrap justify-between items-center gap-2'>
            <span className='font-bold text-amber-300 uppercase block'>Site Logo (Branding)</span>
            <button type='button' onClick={() => commitSection('Site Logo', { site_logo_url: siteLogoUrl })} className='px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] cursor-pointer'>Update Logo</button>
          </div>
          <div className='flex flex-wrap items-center gap-3'>
            <div className='w-16 h-16 rounded-xl bg-[#071738] border border-[#173b7d] flex items-center justify-center overflow-hidden shrink-0'>
              {siteLogoUrl ? <img src={siteLogoUrl} alt='Site logo' className='max-w-full max-h-full object-contain' /> : <span className='text-[9px] text-slate-500 font-bold text-center px-1'>NO LOGO</span>}
            </div>
            <div className='flex-1 min-w-[150px] space-y-2'>
              <input value={siteLogoUrl?.startsWith('data:') ? '' : (siteLogoUrl || '')} onChange={(e) => setSiteLogoUrl(e.target.value)} placeholder='Logo image URL (or upload)' className='w-full p-2 rounded bg-[#071738] border border-[#173b7d] text-white text-base sm:text-xs' />
              <div className='flex flex-wrap gap-2'>
                <label className='px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px] cursor-pointer'>Upload Logo<input type='file' accept='image/*' className='hidden' onChange={(e) => { const file = e.target.files?.[0]; if (!file || !file.type.startsWith('image/')) return; if (file.size > 1024 * 1024) { notifyWarning('Logo Too Large', 'Please choose an image under 1 MB.'); return; } const reader = new FileReader(); reader.onload = () => setSiteLogoUrl(String(reader.result || '')); reader.readAsDataURL(file); }} /></label>
                {siteLogoUrl && <button type='button' onClick={() => setSiteLogoUrl('')} className='px-3 py-2 rounded-lg bg-rose-500/20 text-rose-300 font-bold text-[11px] cursor-pointer'>Remove</button>}
              </div>
              <p className='text-[10px] text-slate-400'>Shown at the left of the mobile & desktop header and in the side menu. PNG with transparent background works best. Max 1 MB.</p>
            </div>
          </div>
        </div>
        {/* Favicon: the browser-tab / home-screen icon, generated from
            one uploaded image into every size browsers request and
            served live from the database setting. */}
        <div className='bg-[#030a1a] p-4 rounded-xl border border-violet-400/30 space-y-3'>
          <div className='flex flex-wrap justify-between items-center gap-2'>
            <span className='font-bold text-violet-300 uppercase block'>Favicon (Tab Icon)</span>
            <button type='button' onClick={() => commitSection('Favicon', { favicon_url: faviconUrl })} className='px-3 py-1 rounded bg-violet-500 hover:bg-violet-400 text-white font-bold text-[10px] cursor-pointer'>Update Favicon</button>
          </div>
          <div className='flex flex-wrap items-center gap-3'>
            <div className='flex items-end gap-2 shrink-0'>
              <div className='w-16 h-16 rounded-xl bg-[#071738] border border-[#173b7d] flex items-center justify-center overflow-hidden'>
                {faviconPreviewSrc(faviconUrl) ? <img src={faviconPreviewSrc(faviconUrl)} alt='Favicon preview' className='w-full h-full object-cover' /> : <span className='text-[9px] text-slate-500 font-bold text-center px-1'>NO ICON</span>}
              </div>
              {faviconPreviewSrc(faviconUrl, '32') && <img src={faviconPreviewSrc(faviconUrl, '32')} alt='Favicon 32px' className='w-8 h-8 rounded border border-[#173b7d]' />}
              {faviconPreviewSrc(faviconUrl, '16') && <img src={faviconPreviewSrc(faviconUrl, '16')} alt='Favicon 16px' className='w-4 h-4 rounded-sm border border-[#173b7d]' />}
            </div>
            <div className='flex-1 min-w-[150px] space-y-2'>
              <div className='flex flex-wrap gap-2'>
                <label className={`px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px] cursor-pointer ${faviconBusy ? 'opacity-60 pointer-events-none' : ''}`}>{faviconBusy ? 'Processing…' : 'Upload Favicon'}<input type='file' accept='image/*' className='hidden' onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file || !file.type.startsWith('image/')) return; if (file.size > 2 * 1024 * 1024) { notifyWarning('Image Too Large', 'Please choose an image under 2 MB.'); return; } setFaviconBusy(true); try { const json = await processFaviconImage(file); setFaviconUrl(json); notifySuccess('Favicon Ready', 'Optimized into 512, 192, 180, 32 and 16 px. Press Update Favicon to publish it.'); } catch { notifyError('Processing Failed', 'That image could not be processed. Try a PNG or JPG.'); } finally { setFaviconBusy(false); } }} /></label>
                {faviconUrl && <button type='button' onClick={() => setFaviconUrl('')} className='px-3 py-2 rounded-lg bg-rose-500/20 text-rose-300 font-bold text-[11px] cursor-pointer'>Remove</button>}
              </div>
              <p className='text-[10px] text-slate-400'>Upload any image — it is center-cropped and auto-resized into 512×512, 192, 180, 32 &amp; 16 px PNGs, saved to the database and shown as the browser tab icon in real time. A square image works best. Max 2 MB.</p>
            </div>
          </div>
        </div>
        {/* Login Session Duration */}
        <div className='bg-[#030a1a] p-4 rounded-xl border border-cyan-400/30 space-y-3'>
          <div className='flex flex-wrap justify-between items-center gap-2'>
            <span className='font-bold text-cyan-300 uppercase block'>Login Session Duration</span>
            <button type='button' onClick={() => commitSection('Login Session', { session_duration_days: sessionDays })} className='px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[10px] cursor-pointer whitespace-nowrap shrink-0'>Update</button>
          </div>
          <p className='text-[11px] text-slate-400 leading-relaxed'>
            How many days a user (or admin) stays logged in on the same browser after signing in. Until this limit is reached — or the browser's site data is cleared — the login is kept alive automatically, even if the browser or app is closed and reopened.
          </p>
          <div className='flex flex-wrap gap-1.5'>
            {[1, 2, 7, 15, 30, 90, 180, 365].map((d) => (
              <button key={d} type='button' onClick={() => setSessionDays(d)} className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer border ${sessionDays === d ? 'bg-cyan-600 text-white border-cyan-400' : 'bg-[#071738] text-slate-300 border-[#173b7d] hover:border-cyan-500/50'}`}>
                {d} {d === 1 ? 'day' : 'days'}
              </button>
            ))}
          </div>
          <div>
            <label className='text-[10px] text-slate-400 block mb-1'>Custom duration (days, 1–365)</label>
            <input
              type='number' min='1' max='365' value={(sessionDays ?? '')}
              onChange={(e) => setSessionDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
              className='w-full p-2 rounded bg-[#071738] border border-[#173b7d] text-white text-base sm:text-xs'
            />
          </div>
        </div>
        </div>

        {/* Currency Section 1: Primary Currency */}
        <div className='bg-[#030a1a] p-4 rounded-xl border border-cyan-400/30 space-y-3'>
          <div className='flex flex-wrap justify-between items-center gap-2'>
            <span className='font-bold text-cyan-300 uppercase block'>Primary Platform Currency</span>
            <button type='button' onClick={() => commitSection('Primary Currency', { base_currency: baseCurrency })} className='px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[10px] cursor-pointer whitespace-nowrap shrink-0'>Update Primary Currency</button>
          </div>
          <div>
            <label className='text-[10px] text-slate-400 block mb-1'>Select Default Base Currency</label>
            <select value={baseCurrency} onChange={(e) => setBaseCurrency(e.target.value)} className='w-full p-2 rounded bg-[#071738] text-white text-base sm:text-xs border border-[#173b7d]'>
              {Object.keys(rates).map((code) => <option key={code} value={code}>{code}</option>)}
            </select>
          </div>
        </div>

        {/* Currency Section 2: Multiple Supported Currencies & Exchange Rates */}
        <div className='bg-[#030a1a] p-4 rounded-xl border border-cyan-400/30 space-y-3'>
          <div className='flex flex-wrap justify-between items-center gap-2'>
            <span className='font-bold text-cyan-300 uppercase block'>Multiple Currencies Manager (Exchange Rates)</span>
            <button type='button' onClick={() => commitSection('Currencies', { exchange_rates: rates, supported_currencies: Object.keys(rates) })} className='px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[10px] cursor-pointer whitespace-nowrap shrink-0'>Update Currencies</button>
          </div>
          <div className='space-y-2'>
            {Object.entries(rates).map(([curr, rate]) => (
              <div key={curr} className='flex flex-wrap items-center gap-2 bg-[#071738] p-2 rounded-lg border border-[#173b7d]'>
                <span className='font-mono font-black text-amber-300 w-16'>{curr}</span>
                <input type='number' step='0.0001' value={(rate as any ?? '')} onChange={(e) => { const val = Number(e.target.value); setRates(prev => ({ ...prev, [curr]: val })); }} className='flex-1 min-w-[110px] p-1.5 rounded bg-[#030a1a] text-white font-bold text-base sm:text-xs' />
                <span className='text-slate-400 text-[10px] whitespace-nowrap'>vs 1 USD</span>
                {curr !== 'USD' && (
                  <button type='button' onClick={() => { const next = { ...rates }; delete next[curr]; setRates(next); }} className='ml-auto px-2.5 py-1.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0'>Remove</button>
                )}
              </div>
            ))}
          </div>
          <div className='flex flex-wrap items-center gap-2 pt-1'>
            <input id='new-curr-code' placeholder='Code (e.g. GBP)' className='p-2 rounded bg-[#071738] text-white font-bold text-base sm:text-xs uppercase flex-1 min-w-[120px] border border-[#173b7d]' />
            <input id='new-curr-rate' type='number' step='0.0001' placeholder='Rate vs USD' className='p-2 rounded bg-[#071738] text-white font-bold text-base sm:text-xs flex-1 min-w-[120px] border border-[#173b7d]' />
            <button type='button' onClick={() => {
              const codeEl = document.getElementById('new-curr-code');
              const rateEl = document.getElementById('new-curr-rate');
              const code = (codeEl as any)?.value.trim().toUpperCase();
              const rate = Number((rateEl as any)?.value);
              if (!code || !rate || rate <= 0) { notifyWarning('Invalid Currency', 'Enter valid currency code and exchange rate.'); return; }
              setRates(prev => ({ ...prev, [code]: rate }));
              if (codeEl) (codeEl as any).value = '';
              if (rateEl) (rateEl as any).value = '';
              notifySuccess('Currency Added', String(code) + ' added successfully.');
            }} className='px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs cursor-pointer whitespace-nowrap w-full sm:w-auto min-h-[44px] sm:min-h-0'>+ Add Currency</button>
          </div>
        </div>

        {/* SMTP Gmail Configuration Section (Dedicated & Separate) */}
        <div className='bg-[#030a1a] p-4 rounded-xl border border-indigo-400/30 space-y-3'>
          <div className='flex flex-wrap justify-between items-center gap-2'>
            <span className='font-bold text-indigo-300 uppercase block'>SMTP Email Configuration</span>
            <div className='flex gap-2'>
              <button
                type='button'
                onClick={async () => {
                  const targetEmail = await inAppPrompt({
                    title: 'Send Test Email',
                    label: 'Enter an email address to send test SMTP email OTP:',
                    defaultValue: smtp.fromEmail || 'test@example.com',
                    confirmText: 'Send Test Email'
                  });
                  if (!targetEmail) return;
                  try {
                    const res = await dispatchApprovalEmail('TEST', { to: targetEmail });
                    if (res?.success) {
                      notifySuccess('SMTP Connected!', res.message || `Test email dispatched successfully to ${targetEmail}`);
                    } else {
                      notifyError('SMTP Error', res?.error || 'Could not send test email.');
                    }
                  } catch (e: any) {
                    notifyError('SMTP Test Failed', e?.message || 'Could not send test email.');
                  }
                }}
                className='px-2.5 py-1 rounded bg-amber-400/20 border border-amber-400/40 text-amber-300 font-bold text-[10px] hover:bg-amber-400 hover:text-slate-950 transition cursor-pointer'
              >
                Send Test Email
              </button>
              <button type='button' onClick={() => commitSection('SMTP Settings', { smtp_config: smtp })} className='px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] cursor-pointer'>Update SMTP</button>
            </div>
          </div>
          <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 text-[10px] text-slate-400'>
            <label>SMTP Host<input value={(smtp.host ?? '')} onChange={(e) => setSmtp(prev => ({ ...prev, host: e.target.value }))} className='w-full p-2 mt-1 rounded bg-[#071738] text-white text-base sm:text-xs border border-[#173b7d]' /></label>
            <label>SMTP Port<input type='number' value={(smtp.port ?? '')} onChange={(e) => setSmtp(prev => ({ ...prev, port: Number(e.target.value) }))} className='w-full p-2 mt-1 rounded bg-[#071738] text-white text-base sm:text-xs border border-[#173b7d]' /></label>
            <label>Gmail Username / Email<input value={(smtp.user ?? '')} onChange={(e) => setSmtp(prev => ({ ...prev, user: e.target.value }))} placeholder='admin@gmail.com' className='w-full p-2 mt-1 rounded bg-[#071738] text-white text-base sm:text-xs border border-[#173b7d]' /></label>
            <label>App Password / Secret<input type='password' value={(smtp.pass ?? '')} onChange={(e) => setSmtp(prev => ({ ...prev, pass: e.target.value }))} placeholder='16-char app password' className='w-full p-2 mt-1 rounded bg-[#071738] text-white text-base sm:text-xs border border-[#173b7d]' /></label>
            <label>From Email<input value={(smtp.fromEmail ?? '')} onChange={(e) => setSmtp(prev => ({ ...prev, fromEmail: e.target.value }))} placeholder='noreply@srinvestment.com' className='w-full p-2 mt-1 rounded bg-[#071738] text-white text-base sm:text-xs border border-[#173b7d]' /></label>
            <label>Sender Name<input value={(smtp.fromName ?? '')} onChange={(e) => setSmtp(prev => ({ ...prev, fromName: e.target.value }))} className='w-full p-2 mt-1 rounded bg-[#071738] text-white text-base sm:text-xs border border-[#173b7d]' /></label>
          </div>
        </div>
        {/* Email Notification Triggers & Templates Builder (Right under SMTP Setup) */}
        <div className='bg-[#030a1a] p-4 rounded-xl border border-amber-400/30 space-y-4'>
          <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#173b7d] pb-3'>
            <div>
              <span className='font-bold text-amber-300 uppercase block text-xs tracking-wider'>
                Email Notification Triggers &amp; Templates Manager
              </span>
              <p className='text-[10px] text-slate-400 mt-0.5'>
                Choose which events send emails to users and customize exact subject lines, headings, and messages.
              </p>
            </div>
            <button
              type='button'
              onClick={() => commitSection('Email Templates & Triggers', emailBundle())}
              className='px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-yellow-300 text-slate-950 font-black text-xs shadow-md transition cursor-pointer self-start sm:self-auto'
            >
              Save Templates &amp; Triggers
            </button>
          </div>

          {/* Email Design & OTP Timing (above the triggers) */}
          <div className='bg-[#071738] border border-[#173b7d] rounded-xl p-3.5 space-y-3'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <span className='text-[11px] font-bold text-slate-300 uppercase tracking-wide'>Email Design &amp; OTP Timing</span>
              <button type='button' onClick={() => commitSection('Email Design & OTP Timing', emailBundle())} className='px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[10px] cursor-pointer whitespace-nowrap'>Save Design &amp; Timing</button>
            </div>
            <div className='flex flex-wrap items-center gap-3 bg-[#030c1f] border border-[#173b7d] rounded-lg p-2.5'>
              <div className='w-14 h-14 rounded-lg bg-[#071738] border border-[#173b7d] flex items-center justify-center overflow-hidden shrink-0'>
                {(emailLogoUrl || siteLogoUrl) ? <img src={emailLogoUrl || siteLogoUrl} alt='Email logo' className='max-w-full max-h-full object-contain' /> : <span className='text-[9px] text-slate-500 font-bold text-center px-1'>NO LOGO</span>}
              </div>
              <div className='flex-1 min-w-[180px]'>
                <span className='text-[10px] text-slate-300 font-bold block'>Email Logo (header of every email)</span>
                <span className='text-[10px] text-slate-500 block'>{emailLogoUrl ? 'Using the dedicated email logo.' : 'No email logo uploaded — emails currently use the site logo.'} Saved to the database and shown in the preview instantly.</span>
              </div>
              <label className='px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px] cursor-pointer whitespace-nowrap'>Upload Email Logo<input type='file' accept='image/*' className='hidden' onChange={(e) => { const file = e.target.files?.[0]; if (!file || !file.type.startsWith('image/')) return; if (file.size > 1024 * 1024) { notifyWarning('Logo Too Large', 'Please choose an image under 1 MB.'); return; } const reader = new FileReader(); reader.onload = () => setEmailLogoUrl(String(reader.result || '')); reader.readAsDataURL(file); }} /></label>
              {emailLogoUrl && <button type='button' onClick={() => setEmailLogoUrl('')} className='px-3 py-2 rounded-lg bg-rose-500/20 text-rose-300 font-bold text-[11px] cursor-pointer whitespace-nowrap'>Remove</button>}
            </div>
            <div className='grid grid-cols-1 md:grid-cols-3 gap-3'>
              <div>
                <label className='text-[10px] text-slate-300 font-bold block mb-1'>OTP Code Expiry (minutes)</label>
                <input type='number' min='1' max='30' value={(otpExpiry ?? '')} onChange={(e) => setOtpExpiry(Number(e.target.value))} className='w-full p-2 rounded-lg bg-[#030c1f] text-white border border-[#173b7d] text-base sm:text-xs outline-none focus:border-amber-400' />
                <p className='text-[10px] text-slate-500 mt-1'>Default 2. A code dies after this long; the user can then request a fresh one. Applies to every OTP email/SMS.</p>
              </div>
              <div>
                <label className='text-[10px] text-slate-300 font-bold block mb-1'>Header Tagline (under the logo)</label>
                <input type='text' value={emailHeaderText} onChange={(e) => setEmailHeaderText(e.target.value)} placeholder='e.g. Secure Gold & Silver Investment' className='w-full p-2 rounded-lg bg-[#030c1f] text-white border border-[#173b7d] text-base sm:text-xs outline-none focus:border-amber-400' />
                <p className='text-[10px] text-slate-500 mt-1'>Leave empty to show only the logo in the header.</p>
              </div>
              <div>
                <label className='text-[10px] text-slate-300 font-bold block mb-1'>Footer Text (one line per row)</label>
                <textarea rows={3} value={emailFooterText} onChange={(e) => setEmailFooterText(e.target.value)} placeholder={DEFAULT_EMAIL_FOOTER_TEXT} className='w-full p-2 rounded-lg bg-[#030c1f] text-white border border-[#173b7d] text-base sm:text-xs outline-none focus:border-amber-400' />
                <p className='text-[10px] text-slate-500 mt-1'>Leave empty to use the built-in footer. {'{{year}}'} becomes the current year.</p>
              </div>
            </div>
          </div>

          {/* Trigger Event Toggles */}
          <div>
            <span className='text-[11px] font-bold text-slate-300 block mb-2 uppercase tracking-wide'>
              1. Automated Email Triggers (Turn ON/OFF when users receive emails)
            </span>
            <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5'>
              {[
                { key: 'otp', label: 'User OTP / Verification Email', desc: 'Sent on login, registration & reset' },
                { key: 'welcome', label: 'Welcome Email', desc: 'Sent when a new account is created' },
                { key: 'deposit_requested', label: 'Deposit Submitted Email', desc: 'Sent when a user submits a deposit' },
                { key: 'deposit_approved', label: 'Deposit Approval Email', desc: 'Sent when admin approves deposit' },
                { key: 'deposit_rejected', label: 'Deposit Rejected Email', desc: 'Sent when admin rejects a deposit' },
                { key: 'daily_profit', label: 'Daily Profit Email', desc: 'Sent when daily profit is credited' },
                { key: 'withdrawal_requested', label: 'Withdrawal Submitted Email', desc: 'Sent when a user requests a withdrawal' },
                { key: 'withdrawal_approved', label: 'Payout Approved Email', desc: 'Sent when payout is approved' },
                { key: 'withdrawal_rejected', label: 'Withdrawal Declined Email', desc: 'Sent when payout is rejected' },
                { key: 'referral_commission', label: 'Referral Commission Email', desc: 'Sent when a referral commission is earned' },
                { key: 'kyc_approved', label: 'KYC Approved Email', desc: 'Sent when KYC is verified' },
                { key: 'kyc_rejected', label: 'KYC Resubmission Email', desc: 'Sent when KYC is declined' },
                { key: 'password_changed', label: 'Password Changed Email', desc: 'Sent after a successful password reset' },
                { key: 'lock_released', label: 'Investment Matured Email', desc: 'Sent when a lock period ends & funds release' },
                { key: 'ticket_reply', label: 'Support Ticket Reply Email', desc: 'Sent when admin replies to a support ticket' }
              ].map(trig => {
                const isEnabled = emailTriggers[trig.key] !== false;
                return (
                  <div
                    key={trig.key}
                    onClick={() => setEmailTriggers(prev => ({ ...prev, [trig.key]: !isEnabled }))}
                    className={`p-2.5 rounded-xl border cursor-pointer transition flex items-start justify-between gap-2 ${
                      isEnabled ? 'bg-[#09224f] border-amber-400/50' : 'bg-[#051330] border-[#173b7d]/60 opacity-60'
                    }`}
                  >
                    <div>
                      <span className='text-xs font-bold text-white block'>{trig.label}</span>
                      <span className='text-[10px] text-slate-400'>{trig.desc}</span>
                    </div>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                      isEnabled ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-slate-700 text-slate-400'
                    }`}>
                      {isEnabled ? 'ACTIVE' : 'MUTED'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          {/* Template Customizer Tabs */}
          <div className='pt-2 border-t border-[#173b7d]/70'>
            <span className='text-[11px] font-bold text-slate-300 block mb-2 uppercase tracking-wide'>
              2. Customize Email Content &amp; Dynamic Tags
            </span>
            <div className='flex flex-wrap gap-1.5 mb-3'>
              {[
                { key: 'otp', label: 'OTP Code' },
                { key: 'welcome', label: 'Welcome' },
                { key: 'deposit_requested', label: 'Deposit Submitted' },
                { key: 'deposit_approved', label: 'Deposit Approved' },
                { key: 'deposit_rejected', label: 'Deposit Rejected' },
                { key: 'daily_profit', label: 'Daily Profit' },
                { key: 'withdrawal_requested', label: 'Withdrawal Submitted' },
                { key: 'withdrawal_approved', label: 'Payout Approved' },
                { key: 'withdrawal_rejected', label: 'Withdrawal Declined' },
                { key: 'referral_commission', label: 'Referral Commission' },
                { key: 'kyc_approved', label: 'KYC Approved' },
                { key: 'kyc_rejected', label: 'KYC Rejected' },
                { key: 'password_changed', label: 'Password Changed' },
                { key: 'lock_released', label: 'Investment Matured' },
                { key: 'ticket_reply', label: 'Support Reply' }
              ].map(item => (
                <button
                  key={item.key}
                  type='button'
                  onClick={() => setActiveTpl(item.key)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    activeTpl === item.key
                      ? 'bg-amber-400 text-slate-950 shadow'
                      : 'bg-[#071738] text-slate-300 hover:text-white border border-[#173b7d]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className='grid gap-4 xl:grid-cols-2 items-start'>
            {/* Template Fields for Active Template */}
            <div className='bg-[#071738] border border-[#173b7d] rounded-xl p-3.5 space-y-3 text-xs'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <span className='font-bold text-amber-300 text-xs uppercase'>
                  Editing: {activeTpl.replace('_', ' ').toUpperCase()} Template
                </span>
                <span className='text-[10px] text-slate-400'>
                  Status: {emailTriggers[activeTpl] !== false ? 'Will send when event happens' : 'Muted (Trigger OFF)'}
                </span>
              </div>

              <div>
                <label className='text-[10px] text-slate-300 font-bold block mb-1'>Subject Line</label>
                <input
                  type='text'
                  value={emailTemplates[activeTpl]?.subject || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEmailTemplates(prev => ({
                      ...prev,
                      [activeTpl]: { ...(prev[activeTpl] || {}), subject: val }
                    }));
                  }}
                  className='w-full p-2 rounded-lg bg-[#030c1f] text-white border border-[#173b7d] text-base sm:text-xs font-mono outline-none focus:border-amber-400'
                />
              </div>

              <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
                <div>
                  <label className='text-[10px] text-slate-300 font-bold block mb-1'>Email Heading Title</label>
                  <input
                    type='text'
                    value={emailTemplates[activeTpl]?.heading || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEmailTemplates(prev => ({
                        ...prev,
                        [activeTpl]: { ...(prev[activeTpl] || {}), heading: val }
                      }));
                    }}
                    className='w-full p-2 rounded-lg bg-[#030c1f] text-white border border-[#173b7d] text-base sm:text-xs outline-none focus:border-amber-400'
                  />
                </div>
                <div>
                  <label className='text-[10px] text-slate-300 font-bold block mb-1'>Insert Dynamic Variable Tag</label>
                  <div className='flex flex-wrap gap-1'>
                    {['{{name}}', '{{amount}}', '{{currency}}', '{{otp}}', '{{expiry_minutes}}', '{{plan_name}}', '{{gateway}}', '{{account}}', '{{reference}}', '{{reason}}', '{{date}}', '{{level}}', '{{percent}}', '{{total_profit}}', '{{unlock_date}}'].map(tag => (
                      <button
                        key={tag}
                        type='button'
                        onClick={() => {
                          setEmailTemplates(prev => ({
                            ...prev,
                            [activeTpl]: {
                              ...(prev[activeTpl] || {}),
                              body: (prev[activeTpl]?.body || '') + ' ' + tag
                            }
                          }));
                        }}
                        className='px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-[#030c1f] text-amber-300 border border-amber-400/30 hover:border-amber-400 hover:text-white'
                        title={`Click to append ${tag} into message body`}
                      >
                        + {tag}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className='text-[10px] text-slate-300 font-bold block mb-1'>Message Body / Template Text</label>
                <textarea
                  rows={3}
                  value={emailTemplates[activeTpl]?.body || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEmailTemplates(prev => ({
                      ...prev,
                      [activeTpl]: { ...(prev[activeTpl] || {}), body: val }
                    }));
                  }}
                  className='w-full p-2 rounded-lg bg-[#030c1f] text-white border border-[#173b7d] text-base sm:text-xs outline-none focus:border-amber-400'
                />
              </div>
            </div>

            {/* Live Preview — the exact shell the mailer sends */}
            <div className='bg-[#071738] border border-[#173b7d] rounded-xl overflow-hidden'>
              <div className='px-3.5 py-2.5 border-b border-[#173b7d] space-y-1'>
                <span className='text-[10px] font-bold text-slate-300 uppercase tracking-wide block'>Live Preview — exactly what the user receives</span>
                <span className='text-[11px] text-slate-400 block truncate'><span className='text-slate-500 font-bold'>Subject:</span> <span className='text-amber-200 font-semibold'>{previewSubject || '(no subject)'}</span></span>
              </div>
              <iframe title='Email template live preview' srcDoc={previewHtml} className='w-full h-[540px] bg-[#030a1a]' sandbox='allow-scripts' />
              <p className='px-3.5 py-2 text-[10px] text-slate-500 border-t border-[#173b7d]'>Sample values are shown in place of dynamic tags. The logo, header tagline and footer update live as you edit.</p>
              <div className='px-3.5 py-3 border-t border-[#173b7d] space-y-2'>
                <label className='text-[10px] text-slate-300 font-bold block'>Footer Text — edit the footer right here (one line per row)</label>
                <textarea rows={3} value={emailFooterText} onChange={(e) => setEmailFooterText(e.target.value)} placeholder={DEFAULT_EMAIL_FOOTER_TEXT} className='w-full p-2 rounded-lg bg-[#030c1f] text-white border border-[#173b7d] text-base sm:text-xs outline-none focus:border-amber-400' />
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <span className='text-[10px] text-slate-500'>{'{{year}}'} becomes the current year. Empty = built-in footer.</span>
                  <button type='button' onClick={() => commitSection('Email Design & OTP Timing', emailBundle())} className='px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[10px] cursor-pointer whitespace-nowrap'>Save Footer &amp; Design</button>
                </div>
              </div>
            </div>
            </div>
          </div>
        </div>

        {/* International SMS Gateways (50+ Global Gateways Supported) */}
        <div className='bg-[#030a1a] p-4 rounded-xl border border-purple-400/30 space-y-3'>
          <div className='flex flex-wrap justify-between items-center gap-2'>
            <div>
              <span className='font-bold text-purple-300 uppercase block'>International SMS Gateways (50+ Providers)</span>
              <span className='text-[10px] text-slate-400'>Select from 50+ global telecommunication &amp; SMS gateways</span>
            </div>
            <button type='button' onClick={() => commitSection('International SMS Gateway', { sms_intl_config: smsIntl })} className='px-3 py-1 rounded bg-purple-600 hover:bg-purple-500 text-white font-bold text-[10px] cursor-pointer'>Update International SMS</button>
          </div>
          <div className='space-y-2 bg-[#071738] p-3 rounded-lg border border-[#173b7d]'>
            <label className='text-[10px] text-slate-400 block font-bold'>Select International SMS Provider ({GLOBAL_SMS_PROVIDERS.length} Available)
              <select 
                value={smsIntl.provider} 
                onChange={(e) => setSmsIntl(prev => ({ ...prev, provider: e.target.value }))} 
                className='w-full p-2 mt-1 rounded bg-[#030a1a] text-white text-base sm:text-xs border border-[#173b7d] focus:border-amber-400 font-bold'
              >
                {GLOBAL_SMS_PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>
            <div className='grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1'>
              <label className='flex items-center gap-2 text-[10px] text-slate-300 font-bold sm:col-span-2'>
                <input type='checkbox' checked={Boolean(smsIntl.enabled)} onChange={(e) => setSmsIntl(prev => ({ ...prev, enabled: e.target.checked }))} className='accent-amber-400' /> Enable selected SMS provider
              </label>
              <label className='text-[10px] text-slate-400 block'>Provider API URL
                <input value={(smsIntl.baseUrl ?? '')} onChange={(e) => setSmsIntl(prev => ({ ...prev, baseUrl: e.target.value }))} placeholder='https://provider.example/api/send' className='w-full p-2 mt-1 rounded bg-[#030a1a] text-white text-base sm:text-xs border border-[#173b7d]' />
              </label>
              <label className='text-[10px] text-slate-400 block'>API Key / Account SID
                <input value={(smsIntl.apiKey ?? '')} onChange={(e) => setSmsIntl(prev => ({ ...prev, apiKey: e.target.value }))} className='w-full p-2 mt-1 rounded bg-[#030a1a] text-white text-base sm:text-xs border border-[#173b7d]' />
              </label>
              <label className='text-[10px] text-slate-400 block'>API Secret / Auth Token
                <input type='password' value={(smsIntl.apiSecret ?? '')} onChange={(e) => setSmsIntl(prev => ({ ...prev, apiSecret: e.target.value }))} className='w-full p-2 mt-1 rounded bg-[#030a1a] text-white text-base sm:text-xs border border-[#173b7d]' />
              </label>
              <label className='text-[10px] text-slate-400 block'>Global Sender ID
                <input value={(smsIntl.senderId ?? '')} onChange={(e) => setSmsIntl(prev => ({ ...prev, senderId: e.target.value }))} className='w-full p-2 mt-1 rounded bg-[#030a1a] text-white text-base sm:text-xs border border-[#173b7d]' />
              </label>
            </div>
          </div>
        </div>

        {/* Platform Controls */}
        <div className='space-y-2'>
          <span className='font-bold text-amber-300 uppercase block'>Platform Controls</span>
          <div className='grid grid-cols-1 sm:grid-cols-2 gap-2'>{Object.entries(toggles).map(([key, value]) => <button type='button' key={key} onClick={() => setToggles((prev) => ({ ...prev, [key]: !value }))} className='flex justify-between items-center p-2 rounded-lg bg-[#030a1a] border border-[#173b7d] text-xs text-slate-300 cursor-pointer'><span>{key.replaceAll('_', ' ')}</span><span className={value ? 'text-emerald-400 font-black' : 'text-rose-400 font-black'}>{value ? 'ON' : 'OFF'}</span></button>)}</div>
        </div>

        <button type='submit' className='px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 text-slate-950 font-black uppercase shadow-lg flex items-center space-x-1.5 cursor-pointer hover:brightness-110 transition'>
          <Save className='w-4 h-4' />
          <span>Save All Platform Settings</span>
        </button>
      </form>
    </div>
  );
}
