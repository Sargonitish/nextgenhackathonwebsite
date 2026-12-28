const CACHE_NAME = 'hackx-app-v2';
const PRECACHE_URLS = ['/offline', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
      .catch(() => {})
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache auth, authenticated user pages, PII/QR token endpoints, or staff API endpoints
  if (
    url.pathname === '/me' ||
    url.pathname.startsWith('/me/') ||
    url.pathname === '/api/public/me' ||
    url.pathname.startsWith('/api/public/me/') ||
    url.pathname === '/api/public/team-lookup' ||
    url.pathname.startsWith('/api/auth/') ||
    url.pathname.startsWith('/api/admin/') ||
    url.pathname.startsWith('/api/organizer/') ||
    url.pathname.startsWith('/api/staff/')
  ) {
    return;
  }

  const isOfflineCriticalPage =
    url.pathname === '/offline' ||
    url.pathname.startsWith('/register/success/');

  const isCacheablePublicApi =
    url.pathname === '/api/public/site' ||
    url.pathname === '/api/public/timer';

  const isStaticAsset =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.ico') ||
    url.pathname.endsWith('.woff2');

  if (isOfflineCriticalPage || isCacheablePublicApi || isStaticAsset) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            event.waitUntil(
              caches
                .open(CACHE_NAME)
                .then((cache) => cache.put(req, clone))
                .catch(() => {})
            );
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          if (req.mode === 'navigate') {
            const offlinePage = await caches.match('/offline');
            if (offlinePage) return offlinePage;
          }
          return new Response('Offline', { status: 503 });
        })
    );
    return;
  }

  // For other page navigations, fall back cleanly to /offline when network is down
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        const offlinePage = await caches.match('/offline');
        return offlinePage || new Response('Offline', { status: 503 });
      })
    );
  }
});
