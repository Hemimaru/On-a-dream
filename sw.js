/* Service worker: копилка открывается и без интернета.
   Сначала берём свежие файлы из сети (с проверкой, что они не устарели), при её отсутствии — из кэша. */
const CACHE = 'kopilka-v18';
const SHELL = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'manifest.webmanifest',
  'icons/night-180.png', 'icons/night-192.png', 'icons/night-512.png', 'icons/night-maskable-512.png',
  'icons/jar-180.png', 'icons/jar-192.png', 'icons/jar-512.png', 'icons/jar-maskable-512.png',
  'icons/sun-180.png', 'icons/sun-192.png', 'icons/sun-512.png', 'icons/sun-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Сначала отдаём то, что уже лежит в памяти телефона (мгновенно, без интернета и при слабой сети),
   а свежую версию докачиваем в фоне. Если файлы на сайте изменились, страница сама обновится при следующем удобном моменте. */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await cache.match('index.html') : undefined);

    const refresh = fetch(req, { cache: 'no-cache' })
      .then(async (res) => {
        if (res && res.ok) {
          const old = hit && (hit.headers.get('etag') || hit.headers.get('last-modified'));
          const cur = res.headers.get('etag') || res.headers.get('last-modified');
          await cache.put(req, res.clone());
          if (hit && old && cur && old !== cur) {
            const all = await self.clients.matchAll();
            all.forEach((c) => c.postMessage('updated'));
          }
        }
        return res;
      })
      .catch(() => undefined);

    if (hit) {
      event.waitUntil(refresh);
      return hit;
    }
    const res = await refresh;
    return res || Response.error();
  })());
});
