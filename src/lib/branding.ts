// Branding image URLs.
//
// The admin-uploaded logo (~500 KB) and favicon set (~384 KB) are stored
// in system_settings as base64 data-URIs. Embedding those blobs in the
// page HTML made the homepage document ~3.7 MB — on a phone connection
// the site appeared to never open (Noman's report, 2026-12-03). The
// images are now served by the /branding/logo and /branding/favicon
// routes (real image responses with long cache headers), and every
// surface that used to carry the data-URI carries a short route URL
// instead. The ?v= parameter is a content hash, so a newly uploaded
// image busts the cache while an unchanged one stays cached.

export function hashString(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36) + s.length.toString(36);
}

export function isDataUri(v: any): boolean {
  return typeof v === 'string' && v.startsWith('data:');
}

// site_logo_url value -> what <img src> should use. Data-URIs become
// the cached route URL; http(s) URLs and empty values pass through.
export function logoRouteUrl(value: any): string {
  if (!value) return '';
  const s = String(value);
  if (isDataUri(s)) return `/branding/logo?v=${hashString(s)}`;
  return s;
}

// favicon_url raw stored value (JSON set or single data-URI) -> the
// route URL for one size. Returns '' when there is no custom favicon.
export function faviconRouteUrl(rawValue: any, size: number): string {
  if (!rawValue) return '';
  const s = typeof rawValue === 'string' ? rawValue : JSON.stringify(rawValue);
  if (!s) return '';
  if (/^https?:\/\//i.test(s.trim())) return s.trim();
  return `/branding/favicon?size=${size}&v=${hashString(s)}`;
}
