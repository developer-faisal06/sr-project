import { hashString } from '../../../lib/branding';

// Serves the admin-uploaded site logo (stored in system_settings as a
// base64 data-URI) as a REAL image response with long cache headers,
// so the ~500 KB blob never rides inside the page HTML again — the
// homepage document was ~3.7 MB because of these embedded images and
// barely opened on phone connections (2026-12-03).

export const dynamic = 'force-dynamic';

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'
};

async function fetchLogoValue(): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return '';
  const res = await fetch(`${url}/rest/v1/system_settings?id=eq.global_config&select=site_logo_url`, {
    headers: { apikey: anon, Authorization: `Bearer ${anon}` },
    next: { revalidate: 30 }
  });
  if (!res.ok) return '';
  const rows = await res.json();
  return (Array.isArray(rows) ? rows[0]?.site_logo_url : '') || '';
}

export async function GET() {
  try {
    const value = await fetchLogoValue();
    if (!value) return new Response('Not found', { status: 404 });
    if (/^https?:\/\//i.test(value)) {
      return Response.redirect(value, 302);
    }
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(value);
    if (!m) return new Response('Not found', { status: 404 });
    const body = m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3]));
    return new Response(body, {
      headers: {
        'Content-Type': m[1] || 'image/png',
        ETag: `"${hashString(value)}"`,
        ...CACHE_HEADERS
      }
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
