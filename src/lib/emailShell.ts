// Shared email shell (header + content + footer) used by BOTH the real
// mailer (src/lib/smtpService.ts) and the admin live preview in
// SystemConfig — so what the admin sees while editing templates is
// exactly what users receive. Pure string building: no server imports,
// safe to use in the browser.
//
// - logoSrc: an http(s) URL, a data URI (preview), or a cid: reference
//   (real sends attach the logo and reference it by cid).
// - headerText: optional tagline printed under the logo (admin setting
//   email_header_text). Empty = logo only.
// - footerText: admin setting email_footer_text, one line per row.
//   {{year}} is replaced with the current year. Empty = the built-in
//   default below.

export const DEFAULT_EMAIL_FOOTER_TEXT = [
  'Thank you for being with SR Investment — your trust means everything to us.',
  'Need any help? Just reply to this email, or reach us anytime from Live Support inside your dashboard.',
  '© {{year}} SR Investment Limited. All rights reserved.'
].join('\n');

const escapeHtml = (s: string) =>
  String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function buildEmailHtml({
  logoSrc = '',
  headerText = '',
  footerText = '',
  contentHtml = ''
}: {
  logoSrc?: string;
  headerText?: string;
  footerText?: string;
  contentHtml?: string;
}) {
  const cleanLogo = String(logoSrc || '').trim();
  const headerInner = cleanLogo
    ? `<img src="${cleanLogo}" alt="SR Investment" class="logo-img" />`
    : `<div class="logo">SR <span>INVESTMENT</span></div>`;
  const tagline = String(headerText || '').trim()
    ? `<p class="header-tagline">${escapeHtml(String(headerText).trim())}</p>`
    : '';

  const year = String(new Date().getFullYear());
  const footerSource = String(footerText || '').trim() || DEFAULT_EMAIL_FOOTER_TEXT;
  const footerHtml = footerSource
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => {
      let html = escapeHtml(line).replace(/\{\{year\}\}/g, year);
      if (i === 0) html = html.replace(/SR Investment/g, '<strong>SR Investment</strong>');
      return `<p${i === 0 ? ' class="footer-thanks"' : ''}>${html}</p>`;
    })
    .join('\n      ');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #030a1a; color: #f8fafc; margin: 0; padding: 0; }
    .container { max-width: 580px; margin: 24px auto; background: #071738; border: 1px solid #173b7d; border-radius: 20px; overflow: hidden; }
    .header { background: linear-gradient(135deg, #091f4d, #0e3b91); padding: 28px 20px 24px; text-align: center; border-bottom: 2px solid #fbbf24; }
    .logo-img { max-height: 76px; max-width: 260px; width: auto; height: auto; display: inline-block; }
    .logo { font-size: 22px; font-weight: 900; color: #ffffff; letter-spacing: 1px; }
    .logo span { color: #fbbf24; }
    .header-tagline { margin: 10px 0 0; font-size: 12px; color: #bfdbfe; letter-spacing: 0.4px; }
    .content { padding: 30px 26px; color: #e2e8f0; font-size: 16px; line-height: 1.75; }
    .content h2 { color: #ffffff; font-size: 22px; margin-top: 0; }
    .otp-box { background: #030c1f; border: 2px dashed #fbbf24; border-radius: 16px; padding: 22px 18px; text-align: center; margin: 22px 0 10px; }
    .otp-code { font-family: 'Courier New', monospace; font-size: 36px; font-weight: 900; color: #fbbf24; letter-spacing: 10px; margin: 0; -webkit-user-select: all; user-select: all; cursor: pointer; }
    .copy-btn { display: inline-block; margin-top: 14px; background: #fbbf24; color: #231a00; font-size: 11px; font-weight: 800; letter-spacing: 1.5px; padding: 8px 16px; border-radius: 999px; text-transform: uppercase; }
    .copy-hint { font-size: 12px; color: #94a3b8; text-align: center; margin: 6px 0 0; }
    .info-card { background: #030c1f; border: 1px solid #1a3c75; border-radius: 12px; padding: 14px; margin: 16px 0; }
    .info-row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #0f2b5a; font-size: 14px; }
    .info-row:last-child { border-bottom: none; }
    .badge-approved { background: rgba(16, 185, 129, 0.2); color: #34d399; padding: 3px 8px; border-radius: 6px; font-weight: 800; font-size: 11px; }
    .badge-rejected { background: rgba(244, 63, 94, 0.2); color: #fb7185; padding: 3px 8px; border-radius: 6px; font-weight: 800; font-size: 11px; }
    .footer { background: #040e24; padding: 22px 18px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #122c5e; line-height: 1.7; }
    .footer-thanks { color: #cbd5e1; font-size: 13px; margin: 0 0 4px; }
    .footer-thanks strong { color: #fbbf24; }
    .footer p { margin: 2px 0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      ${headerInner}
      ${tagline}
    </div>
    <div class="content">
      ${contentHtml}
    </div>
    <div class="footer">
      ${footerHtml}
    </div>
  </div>
</body>
</html>
  `;
}
