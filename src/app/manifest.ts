import type { MetadataRoute } from 'next';

// PWA manifest: lets users install SR Investment to their home screen
// (required for Web Push on iOS Safari) and makes browser push
// notifications present with the app name + icon, like a native app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'SR Investment',
    short_name: 'SR Invest',
    description: 'SR Investment platform — deposits, daily profit, referrals and instant alerts.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    // Related apps so Chrome's getInstalledRelatedApps() can detect an
    // existing install when "Install App" is tapped: the PWA itself
    // (webapp self-reference) and the Android APK (platform "play" with
    // the app's package id — detection works because the APK is linked
    // to this site through /.well-known/assetlinks.json and its own
    // asset statements). When either is found, the install popup says
    // the app is already installed instead of downloading again.
    related_applications: [
      { platform: 'webapp', url: 'https://srinvestmu.vercel.app/manifest.webmanifest' },
      { platform: 'play', id: 'com.srinvestment.app' }
    ],
    background_color: '#051330',
    theme_color: '#07193d',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  };
}
