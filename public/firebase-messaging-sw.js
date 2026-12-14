/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-messaging-compat.js');

const PWA_STATIC_CACHE = 'gs-music-pwa-v2';
const PRECACHE_ASSETS = [
  '/offline',
  '/manifest.json',
  '/favicon.ico',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/musics_logo.png',
];

const INLINE_OFFLINE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>You Are Offline - GaneshSpace Music</title>
<style>
  body{margin:0;min-height:100vh;background:#121212;color:#fff;font-family:system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:24px;}
  .wrap{max-width:520px;margin:0 auto;}
  .tag{color:#1ed760;font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;}
  h1{font-size:36px;margin:10px 0 12px;font-weight:900;letter-spacing:-.02em;}
  p{color:#d4d4d4;font-size:15px;line-height:1.6;margin:0 0 24px;}
  button{background:#1ed760;color:#000;border:0;border-radius:8px;padding:12px 20px;font-size:14px;font-weight:800;cursor:pointer;}
</style>
</head>
<body>
  <div class="wrap">
    <div class="tag">No Internet Connection</div>
    <h1>You are offline.</h1>
    <p>Check your Wi-Fi or mobile data connection and try again to open GaneshSpace Music.</p>
    <button onclick="window.location.reload()">Try Again</button>
  </div>
</body>
</html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PWA_STATIC_CACHE)
      .then((cache) =>
        Promise.all(
          PRECACHE_ASSETS.map((assetUrl) =>
            cache.add(assetUrl).catch(() => {})
          )
        )
      )
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('gs-music-pwa-') && k !== PWA_STATIC_CACHE).map((k) => caches.delete(k))
        )
      )
      .catch(() => {})
      .then(() => self.clients.claim())
  );
});

// Static-asset caching + offline navigation fallback for Web, PWA, and Android TWA
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API calls, auth handlers, or Next.js HMR dev sockets
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/_next/webpack') ||
    url.pathname.includes('firebase-messaging-sw.js')
  ) {
    return;
  }

  // Network-first page navigation with branded /offline fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && url.pathname === '/offline') {
            const clone = res.clone();
            caches.open(PWA_STATIC_CACHE).then((c) => c.put('/offline', clone)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cachedOffline = await caches.match('/offline');
          if (cachedOffline) return cachedOffline;
          const cachedPage = await caches.match(req);
          if (cachedPage) return cachedPage;
          return new Response(INLINE_OFFLINE_HTML, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        })
    );
    return;
  }

  const isCacheableStatic =
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/screenshots/') ||
    url.pathname.startsWith('/_next/static/') ||
    url.pathname === '/manifest.json' ||
    url.pathname === '/favicon.ico';

  if (isCacheableStatic) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(PWA_STATIC_CACHE).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        });
      })
    );
  }
});

(function initMessagingSw() {
  try {
    const params = new URLSearchParams(self.location.search || '');
    const apiKey = params.get('apiKey');
    const projectId = params.get('projectId');
    const messagingSenderId = params.get('messagingSenderId');
    const appId = params.get('appId');

    if (apiKey && projectId && messagingSenderId && appId) {
      if (!firebase.apps.length) {
        firebase.initializeApp({
          apiKey,
          authDomain: params.get('authDomain') || `${projectId}.firebaseapp.com`,
          projectId,
          storageBucket: params.get('storageBucket') || '',
          messagingSenderId,
          appId,
        });
      }

      const messaging = firebase.messaging();
      messaging.onBackgroundMessage((payload) => {
        const title = payload?.notification?.title || payload?.data?.title || 'GaneshSpace Music';
        const body = payload?.notification?.body || payload?.data?.body || 'New vibes are waiting for you.';
        const image = payload?.notification?.image || payload?.data?.image || '';
        const targetUrl = payload?.fcmOptions?.link || payload?.data?.url || '/musics';

        const options = {
          body,
          icon: '/icons/icon-192x192.png',
          badge: '/icons/icon-96x96.png',
          data: { url: targetUrl },
          ...(image ? { image } : {}),
        };

        return self.registration.showNotification(title, options);
      });
    }
  } catch (err) {
    console.error('[firebase-messaging-sw] Init error:', err);
  }
})();

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || '/musics';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
