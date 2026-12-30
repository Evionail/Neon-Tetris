const CACHE = 'neon-arcade-v1';
const ASSETS = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'ui/app.css', 'ui/app.js', 'ui/dom.js',
  'ui/GameScreen.js', 'core/audio.js', 'core/canvas.js', 'core/storage.js', 'games/tetris.js', 'games/snake.js',
  'https://unpkg.com/react@18.3.1/umd/react.production.min.js',
  'https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js',
  'https://unpkg.com/htm@3.1.1/dist/htm.module.js'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));

self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('neon-arcade-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

// Network-first: en desarrollo ves tus cambios al recargar; sin red responde la caché
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(async () => (await caches.match(e.request)) || Response.error()));
});
