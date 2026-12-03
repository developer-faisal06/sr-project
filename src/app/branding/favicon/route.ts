import { hashString } from '../../../lib/branding';
import { parseFaviconSet } from '../../../lib/favicon';

// Serves one size of the admin-uploaded favicon set (stored in
// system_settings as a JSON object of base64 data-URIs) as a REAL
// image response with long cache headers, so the ~384 KB set never
// rides inside the page HTML again (see branding/logo/route.ts).

export const dynamic = 'force-dynamic';

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'
};

const STATIC_FALLBACK: Record<string, string> = {
  '512': '/icons/icon-512.png',
  '192': '/icons/icon-192.png',
  '180': '/icons/apple-touch-icon.png',
  '32': '/icons/icon-192.png',
  '16': '/icons/icon-192.png'
};

async function fetchFaviconValue(): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return '';
  const res = await fetch(`${url}/rest/v1/system_settings?id=eq.global_config&select=favicon_url`, {
    headers: { apikey: anon, Authorization: `Bearer ${anon}` },
    next: { revalidate: 30 }
  });
  if (!res.ok) return '';
  const rows = await res.json();
  return (Array.isArray(rows) ? rows[0]?.favicon_url : '') || '';
}

export async function GET(req: Request) {
  try {
    const sizeParam = new URL(req.url).searchParams.get('size') || '512';
    const size = ['512', '192', '180', '32', '16'].includes(sizeParam) ? sizeParam : '512';
    const raw = await fetchFaviconValue();
    const set = parseFaviconSet(raw || null);
    const value = set ? (set[size as keyof typeof set] || set['512'] || set['192'] || set['32'] || '') : '';
    if (!value) {
      return Response.redirect(new URL(STATIC_FALLBACK[size], req.url), 302);
    }
    if (/^https?:\/\//i.test(value)) {
      return Response.redirect(value, 302);
    }
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(value);
    if (!m) return Response.redirect(new URL(STATIC_FALLBACK[size], req.url), 302);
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
