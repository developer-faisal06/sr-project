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
