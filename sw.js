// Guarda la app en el dispositivo para que funcione sin conexión.
// Al cambiar cualquier archivo de la app, sube VERSION para que se actualice.
// Las cachés se comparten con otras apps del mismo dominio: aquí solo se tocan las que empiezan por "cartas-".
const VERSION = 'cartas-v4', OCR = 'cartas-ocr-1';
const ARCHIVOS = ['./', 'index.html', 'styles.css', 'datos.js', 'sync.js', 'app.js', 'vision.js', 'escaner.js', 'nombres.json', 'fichas.json', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  'fonts/alegreya-latin-700-normal.woff2', 'fonts/alegreya-latin-800-normal.woff2',
  'fonts/alegreya-sans-latin-400-normal.woff2', 'fonts/alegreya-sans-latin-500-normal.woff2', 'fonts/alegreya-sans-latin-700-normal.woff2'];

self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('cartas-') && k !== VERSION && k !== OCR).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // El lector de texto se descarga una sola vez.
  if (url.pathname.includes('/vendor/ocr/')) {
    e.respondWith(caches.open(OCR).then(async c => {
      const r = await c.match(e.request); if (r) return r;
      const n = await fetch(e.request); if (n.ok) await c.put(e.request, n.clone()); return n;
    }));
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    try {
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      const r = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('index.html'));
      if (r) return r;
      throw err;
    }
  })());
});
