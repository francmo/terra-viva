const CACHE_VERSION = 'terra-viva-v1.3.2';

const STATIC_ASSETS = [
  '/index.html',
  '/info.html',
  '/manifest.json',
  '/data/climate-data.json',
  '/data/fallback-texts.json',
  '/icons/favicon.svg',
  '/icons/icon-192.svg',
  '/icons/icon-512.svg',
  // Satellite images - Copernicus/ESA (20 images)
  '/images/ice/ice-01.webp',
  '/images/ice/ice-03.webp',
  '/images/ice/ice-04.webp',
  '/images/forests/forests-01.webp',
  '/images/forests/forests-02.webp',
  '/images/forests/forests-03.webp',
  '/images/forests/forests-05.webp',
  '/images/oceans/oceans-01.webp',
  '/images/oceans/oceans-02.webp',
  '/images/oceans/oceans-03.webp',
  '/images/oceans/oceans-04.webp',
  '/images/cities/cities-01.webp',
  '/images/cities/cities-02.webp',
  '/images/cities/cities-03.webp',
  '/images/cities/cities-04.webp',
  '/images/cities/cities-05.webp',
  '/images/atmosphere/atmosphere-01.webp',
  '/images/atmosphere/atmosphere-02.webp',
  '/images/atmosphere/atmosphere-03.webp',
  '/images/atmosphere/atmosphere-04.webp',
];

// Si legge solo dalla cache di questa versione. Una cache precedente rimasta
// per caso non può mescolare i suoi file a quelli nuovi.
const fromCache = (request, options) =>
  caches.open(CACHE_VERSION).then((cache) => cache.match(request, options));

// Install: cache static assets.
// NIENTE skipWaiting automatico: il nuovo SW resta in "waiting" finché la
// pagina non lo autorizza (messaggio SKIP_WAITING). Così un aggiornamento non
// prende mai il controllo a metà di una performance.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      console.log('[SW] Caching static assets');
      await cache.addAll(STATIC_ASSETS);
      // Script e fogli di stile hanno l'hash nel nome: si leggono dall'index
      // appena salvato, così l'app è completa senza rete dalla prima visita.
      const html = await (await cache.match('/index.html')).text();
      const bundles = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
      await cache.addAll(bundles);
    })
  );
});

// La pagina decide quando attivare il nuovo SW (subito in welcome,
// su consenso dell'utente durante la performance).
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Activate: clean old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => {
            console.log('[SW] Removing old cache:', key);
            return caches.delete(key);
          })
      )
    )
  );
  self.clients.claim();
});

// Fetch strategy
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Gemini API: network-only (generative, non cacheable)
  if (url.hostname === 'generativelanguage.googleapis.com') {
    event.respondWith(fetch(event.request));
    return;
  }

  // Google Fonts: stale-while-revalidate
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(CACHE_VERSION).then((cache) =>
        cache.match(event.request, { ignoreVary: true }).then((cached) => {
          const fetched = fetch(event.request).then((response) => {
            if (response.ok) cache.put(event.request, response.clone());
            return response;
          }).catch(() => cached || Response.error());
          return cached || fetched;
        })
      )
    );
    return;
  }

  // Pagine: network-first (così lo script di cache-bust vede sempre l'ultima
  // versione). Ogni pagina ha la sua chiave, '/' e '/index.html' sono la stessa.
  // Senza rete, una pagina mai vista ricade sull'app.
  const isNavigation = event.request.mode === 'navigate'
    || url.pathname === '/'
    || url.pathname === '/index.html';
  if (isNavigation) {
    const pageKey = url.pathname === '/' ? '/index.html' : url.pathname;
    event.respondWith(
      fetch(event.request).then((response) => {
        const isHTML = (response.headers.get('content-type') || '').includes('text/html');
        if (response.ok && isHTML) {
          const responseClone = response.clone();
          caches.open(CACHE_VERSION).then((cache) => {
            cache.put(pageKey, responseClone);
          });
        }
        return response;
      }).catch(async () => (await fromCache(pageKey)) || fromCache('/index.html'))
    );
    return;
  }

  // Static assets, images, JS, CSS: cache-first (Vite gives them hashed filenames)
  event.respondWith(
    // ignoreVary: gli script con crossorigin mandano Origin, la copia salvata
    // all'installazione no, e con un server che risponde Vary: Origin la
    // ricerca andrebbe a vuoto.
    fromCache(event.request, { ignoreVary: true }).then((cached) => {
      if (cached) return cached;

      return fetch(event.request).then((response) => {
        if (response.status === 200 && event.request.method === 'GET') {
          const responseClone = response.clone();
          caches.open(CACHE_VERSION).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      }).catch(() => Response.error());
    })
  );
});
