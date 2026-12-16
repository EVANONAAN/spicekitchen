const CACHE_NAME = 'spice-kitchen-shell-v1';
const APP_SHELL_URLS = [
  '/',
  '/kiosk',
  '/pos',
  '/admin',
  '/display',
  '/preview',
  '/manifest.json',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of APP_SHELL_URLS) {
        try {
          await cache.add(new Request(url, { cache: 'reload' }));
        } catch {
          // Ignore individual route failure during offline/build
        }
      }
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // App Router RSC soft-navigation fetches + Navigation requests: network-first, cached fallback
  const isRscSoftNav = req.headers.get('rsc') === '1' || url.searchParams.has('_rsc');
  if (req.mode === 'navigate' || isRscSoftNav) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            void caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          const byPath = await caches.match(url.pathname);
          if (byPath) return byPath;
          return (await caches.match('/kiosk')) || (await caches.match('/')) || Response.error();
        })
    );
    return;
  }

  // Static chunks/assets: cache-first, populate on miss
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/videos/') ||
    url.pathname.endsWith('.json') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.ico')
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            void caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
  }
});
