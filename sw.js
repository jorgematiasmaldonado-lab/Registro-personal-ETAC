// Service worker · ETAC Registro de Personal en Operativos
// Permite abrir la app sin internet (después de haberla abierto una vez con señal).
// Maldonado Jorge Matias · JMM Gestiones y Tecnologías
const VERSION = 'etac-v29';
const APP = [
  './', 'index.html', 'registro.html', 'css/app.css',
  'js/config.js', 'js/db.js', 'js/db.firebase.js', 'js/db.demo.js', 'js/panel.js', 'js/registro.js', 'js/util.js', 'js/qr.js', 'js/resumen.js', 'js/informes.js', 'js/estadisticas.js', 'js/capas.js', 'js/equipo.js', 'js/nomina.js', 'js/mapa-informe.js', 'js/vendor/leaflet.esm.js', 'css/leaflet.css',
  'assets/etac.png', 'assets/membrete-cba.jpg', 'assets/jmm.png', 'assets/favicon.png', 'assets/icon-192.png', 'assets/icon-512.png',
  'manifest-registro.json', 'manifest-panel.json',
];
const FB = '10.12.2';
const EXTERNOS = ['app', 'auth', 'firestore'].map(m => `https://www.gstatic.com/firebasejs/${FB}/firebase-${m}.js`);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(APP);
    await Promise.all(EXTERNOS.map(u => fetch(u, { mode: 'cors' }).then(r => r.ok && c.put(u, r)).catch(() => {})));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Firebase (datos y sesión) nunca pasa por el caché: lo maneja el propio Firebase sin conexión
const SIN_CACHE = /firestore\.googleapis|identitytoolkit|securetoken|googleapis\.com\/(?!css)|firebaseinstallations/;
const conTiempo = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (SIN_CACHE.test(url.href)) return;

  // Librerías externas (Firebase SDK, Excel): primero caché
  if (url.origin !== location.origin) {
    if (!/gstatic\.com|jsdelivr\.net/.test(url.host)) return;
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r;
    })());
    return;
  }

  // Archivos propios: red primero (para tener siempre la última versión); sin señal, caché
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    try {
      const r = await conTiempo(fetch(req), req.mode === 'navigate' ? 4000 : 6000);
      if (r.ok) c.put(req.mode === 'navigate' ? url.pathname : req, r.clone());
      return r;
    } catch {
      const hit = await c.match(req, { ignoreSearch: true }) || await c.match(url.pathname, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') return (await c.match(url.pathname.endsWith('index.html') || url.pathname.endsWith('/') ? 'index.html' : 'registro.html'));
      throw new Error('sin conexión');
    }
  })());
});
