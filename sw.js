// Service worker: cho app chạy offline và tự nhận bản mới.
// "__BUILD__" được GitHub Actions thay bằng mã commit mỗi lần đưa lên web,
// nên mỗi lần push là trình duyệt thấy sw.js đổi và tải bản mới về.
const BUILD = '__BUILD__';
const CACHE = 'sotinh-' + BUILD;
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './calc.js',
  './i18n.js',
  './share.js',
  './storage.js',
  './backup.js',
  './config.js',
  './drive.js',
  './live.js',
  './merge3.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sotinh-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});

// Khi chạy thử trên máy (chưa qua GitHub Actions) thì không dùng cache,
// để sửa code là thấy ngay.
const DEV = BUILD.startsWith('__');

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (DEV) return;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const page = await c.match('./index.html');
        if (page) return page;
      }
      return fetch(req);
    }),
  );
});
