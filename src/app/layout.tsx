import '../index.css';
import './globals.css';
import { parseFaviconSet } from '../lib/favicon';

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
    const set = parseFaviconSet(Array.isArray(rows) ? rows[0]?.favicon_url : null);
    if (!set) return fallback;
    const icons: any[] = [];
    if (set['16']) icons.push({ url: set['16'], sizes: '16x16', type: 'image/png' });
    if (set['32']) icons.push({ url: set['32'], sizes: '32x32', type: 'image/png' });
    if (set['192']) icons.push({ url: set['192'], sizes: '192x192', type: 'image/png' });
    if (set['512']) icons.push({ url: set['512'], sizes: '512x512', type: 'image/png' });
    if (!icons.length) return fallback;
    return {
      icon: icons,
      apple: set['180'] || set['192'] || '/icons/apple-touch-icon.png'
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
