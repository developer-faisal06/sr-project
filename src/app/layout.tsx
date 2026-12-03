import '../index.css';
import './globals.css';

export const metadata = {
  title: 'SR Investment',
  description: 'SR Investment platform – Next.js migration',
  // PWA: manifest.ts is auto-linked by Next; these make iOS treat the
  // home-screen install as a standalone app (needed for iOS Web Push).
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'SR Invest' },
  icons: {
    icon: '/favicon.svg',
    apple: '/icons/apple-touch-icon.png'
  }
};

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
