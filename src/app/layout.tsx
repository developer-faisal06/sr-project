import '../index.css';
import './globals.css';
import { parseFaviconSet } from '../lib/favicon';
import { faviconRouteUrl } from '../lib/branding';

// The favicon comes from the DATABASE (System Config → Favicon), so the
// very first page response already carries the admin's icon. Fetched
// server-side with a 30s edge cache; after mount, the client keeps the
// tab icon live from the realtime settings stream (App.tsx effect), so
// a favicon save shows up instantly without waiting for this cache.
async function fetchFaviconIcons() {
  const fallback = {
    icon: '/favicon.svg',
    apple: '/icons/apple-touch-icon.png'
  };
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anon) return fallback;
    const res = await fetch(`${url}/rest/v1/system_settings?id=eq.global_config&select=favicon_url`, {
      headers: { apikey: anon, Authorization: `Bearer ${anon}` },
      next: { revalidate: 30 }
    });
    if (!res.ok) return fallback;
    const rows = await res.json();
    const raw = Array.isArray(rows) ? rows[0]?.favicon_url : null;
    const set = parseFaviconSet(raw);
    if (!set) return fallback;
    // Short cached route URLs, NOT the data-URIs themselves: the set
    // is ~384 KB of base64 and embedding it in every page's <head>
    // (plus the RSC payload) inflated the document to ~3.7 MB.
    const icons: any[] = [];
    for (const size of [16, 32, 192, 512]) {
      if (set[String(size) as keyof typeof set]) {
        icons.push({ url: faviconRouteUrl(raw, size), sizes: `${size}x${size}`, type: 'image/png' });
      }
    }
    if (!icons.length) return fallback;
    return {
      icon: icons,
      apple: (set['180'] || set['192']) ? faviconRouteUrl(raw, 180) : '/icons/apple-touch-icon.png'
    };
  } catch {
    return fallback;
  }
}

export async function generateMetadata() {
  const icons = await fetchFaviconIcons();
  return {
    title: 'SR Investment',
    description: 'SR Investment platform – Next.js migration',
    // PWA: manifest.ts is auto-linked by Next; these make iOS treat the
    // home-screen install as a standalone app (needed for iOS Web Push).
    manifest: '/manifest.webmanifest',
    appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'SR Invest' },
    icons
  };
}

export const viewport = {
  themeColor: '#07193d'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="sr-safe-wrap" suppressHydrationWarning>
      <head />
      <body className="bg-navy-950 text-slate-100 min-h-screen" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
