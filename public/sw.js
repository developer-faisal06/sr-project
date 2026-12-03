/* SR Investment service worker — Web Push delivery.
   Registered by src/lib/pushClient.ts. Handles incoming pushes even
   when the site is fully closed, and focuses/opens the app when a
   notification is tapped. */
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// PWA installability + offline resilience: navigations go to the
// network first (the app is always fresh); only when the network is
// unreachable do we answer with a small branded offline page. API and
// asset requests are never intercepted.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(
          '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SR Investment — Offline</title></head>' +
            '<body style="margin:0;font-family:system-ui,sans-serif;background:#051330;color:#e2e8f0;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px">' +
            '<div><div style="font-size:20px;font-weight:900;color:#fff">SR INVESTMENT</div>' +
            '<p style="color:#94a3b8;font-size:14px;line-height:1.6">You are offline right now.<br>Check your internet connection and open the app again.</p></div></body></html>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        )
    )
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {
    data = { title: 'SR Investment', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'SR Investment';
  const options = {
    body: data.body || '',
    icon: '/icons/icon-512.png',
    badge: '/icons/badge-96.png',
    vibrate: [200, 100, 200],
    renotify: !!data.tag,
    tag: data.tag || undefined,
    data: { url: data.url || '/?page=notifications' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/?page=notifications';
  const targetUrl = new URL(target, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
      return undefined;
    })
  );
});
