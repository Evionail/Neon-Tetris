const CACHE = 'neon-arcade-v7';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'icon.svg',
  'ui/app.css', 'ui/app.js', 'ui/dom.js', 'ui/GameScreen.js',
  'core/audio.js', 'core/canvas.js', 'core/storage.js', 'core/updater.js',
  'games/tetris.js', 'games/snake.js', 'games/minesweeper.js',
  'https://unpkg.com/react@18.3.1/umd/react.production.min.js',
  'https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js',
  'https://unpkg.com/htm@3.1.1/dist/htm.module.js',
];

const isSameOrigin = url => new URL(url, self.location.href).origin === self.location.origin;

const precacheFresh = async () => {
  const cache = await caches.open(CACHE);
  await Promise.all(ASSETS.map(url => {
    const req = isSameOrigin(url) ? new Request(url, { cache: 'reload' }) : new Request(url);
    return cache.add(req).catch(() => {});
  }));
};

self.addEventListener('install', e => e.waitUntil(
  precacheFresh().then(() => self.skipWaiting())
));

self.addEventListener('activate', e => e.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('neon-arcade-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));

self.addEventListener('message', e => {
  if (e.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (e.data?.type === 'FORCE_REFRESH') {
    e.waitUntil((async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter(k => k.startsWith('neon-arcade-')).map(k => caches.delete(k)));
      await precacheFresh();
      e.ports[0]?.postMessage({ ok: true });
    })());
  }
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;

  // Librerías externas con versión fija en URL: cache-first (arranque instantáneo)
  if (!isSameOrigin(e.request.url)) {
    e.respondWith(
      caches.match(e.request).then(cached => cached || fetch(e.request).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return res;
      }))
    );
    return;
  }

  // Archivos propios de la app: network-first con revalidación real (evita HTTP cache obsoleto)
  e.respondWith(
    fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(async () => (await caches.match(e.request)) || Response.error())
  );
});
