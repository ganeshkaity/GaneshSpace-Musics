/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-messaging-compat.js');

const PWA_STATIC_CACHE = 'gs-music-pwa-v1';
const PRECACHE_ASSETS = [
  '/manifest.json',
  '/favicon.ico',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/musics_logo.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PWA_STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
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

// Lightweight static-asset fetch handler required for Android & Desktop PWA installability
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API calls, auth, or Next.js streaming chunks
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/_next/webpack') ||
    url.pathname.includes('firebase-messaging-sw.js')
  ) {
    return;
  }

  const isStaticMedia =
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/screenshots/') ||
    url.pathname === '/manifest.json' ||
    url.pathname === '/favicon.ico';

  if (isStaticMedia) {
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
