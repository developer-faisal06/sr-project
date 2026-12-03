import type { MetadataRoute } from 'next';

// PWA manifest: lets users install SR Investment to their home screen
// (required for Web Push on iOS Safari) and makes browser push
// notifications present with the app name + icon, like a native app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'SR Investment',
    short_name: 'SR Invest',
    description: 'SR Investment platform — deposits, daily profit, referrals and instant alerts.',
    start_url: '/?page=notifications',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#051330',
    theme_color: '#07193d',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  };
}
