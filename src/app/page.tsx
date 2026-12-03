import { defaultSettings, SYSTEM_SETTINGS_PUBLIC_COLUMNS } from '../services/api';
import { logoRouteUrl } from '../lib/branding';
import AppClient from './AppClient';

// Fetch the platform settings on the SERVER so the real logo and notice are
// part of the very first page response — the client app then opens with the
// database values already in hand instead of fetching them seconds later.
// Cached at the edge for 30s; the client still refetches fresh values (and
// receives realtime updates) right after mount.
async function fetchInitialSettings() {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anon) return null;
    const res = await fetch(`${url}/rest/v1/system_settings?id=eq.global_config&select=${encodeURIComponent(SYSTEM_SETTINGS_PUBLIC_COLUMNS)}`, {
      headers: { apikey: anon, Authorization: `Bearer ${anon}` },
      next: { revalidate: 30 }
    });
    if (!res.ok) return null;
    const rows = await res.json();
    const data = Array.isArray(rows) ? rows[0] : null;
    if (!data) return null;

    let parsedFallback: any = {};
    if (data.email_fallback_provider) {
      try { parsedFallback = JSON.parse(data.email_fallback_provider); } catch {}
    }
    const restoredSmtp = parsedFallback.smtp_config || {
      host: data.email_host || 'smtp.gmail.com',
      port: Number(data.email_port || 587),
      user: data.email_from_email || '',
      pass: '',
      fromEmail: data.email_from_email || '',
      fromName: data.email_from_name || 'SR Investment'
    };

    const merged: any = {
      ...defaultSettings,
      ...data,
      smtp_config: { ...restoredSmtp, pass: '' },
      sms_intl_config: parsedFallback.sms_intl_config || undefined
    };
    // Never ship secrets in the page HTML — the client refetches the full
    // settings (including config secrets) through its normal path on mount.
    delete merged.email_fallback_provider;
    delete merged.email_provider_secret_name;
    delete merged.sms_provider_secret_name;
    delete merged.whatsapp_secret_name;
    delete merged.ai_secret_name;
    // Never ship the IMAGE BLOBS in the page HTML either: the logo
    // (~500 KB base64) and the favicon set (~384 KB) were serialized
    // into this document several times over, inflating it to ~3.7 MB
    // so the site barely opened on phone connections (2026-12-03).
    // The logo becomes its cached /branding/logo URL; the favicon is
    // applied by the client from its own settings fetch (layout.tsx
    // already puts the /branding/favicon URLs in the head).
    merged.site_logo_url = logoRouteUrl(merged.site_logo_url);
    merged.favicon_url = '';
    return merged;
  } catch {
    return null;
  }
}

export default async function Page() {
  const initialSettings = await fetchInitialSettings();
  const logoUrl = initialSettings?.site_logo_url || '';
  return (
    <>
      {logoUrl ? <link rel="preload" as="image" href={logoUrl} /> : null}
      <AppClient initialSettings={initialSettings} />
    </>
  );
}
