// Спочатку мережа (щоб iPhone одразу отримував оновлення), кеш — лише без інтернету.
const CACHE = 'spysok';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(clients.claim()));

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  const ours = url.origin === location.origin || url.hostname === 'www.gstatic.com';
  if (request.method !== 'GET' || !ours) return;
  event.respondWith(
    fetch(request)
      .then(response => {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
        return response;
      })
      .catch(() => caches.match(request))
  );
});
