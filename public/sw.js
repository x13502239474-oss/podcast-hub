const SHELL_CACHE = 'podcast-hub-shell-v1';
const DATA_CACHE = 'podcast-hub-data-v1';

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

const DATA_ASSETS = [
  './data/catalog.json',
  './data/charts.json',
  './data/chart-history.json',
  './data/sources-status.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL_ASSETS).catch(() => {})),
      caches.open(DATA_CACHE).then((c) => c.addAll(DATA_ASSETS).catch(() => {})),
    ]).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== DATA_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // 严禁自动缓存外部网络音频流（仅允许用户显式触发缓存到 IndexedDB）
  if (
    request.destination === 'audio' ||
    /\.(mp3|m4a|aac|ogg|wav|flac)(\?|$)/i.test(url.pathname)
  ) {
    return;
  }

  // 同源 JSON 数据：网络优先，离线回退缓存
  if (url.origin === self.location.origin && url.pathname.includes('/data/') && url.pathname.endsWith('.json')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(DATA_CACHE).then((c) => c.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // 同源静态壳资源：Stale-While-Revalidate
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetched = fetch(request)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(SHELL_CACHE).then((c) => c.put(request, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || fetched;
      })
    );
  }
});
