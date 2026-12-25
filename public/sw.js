const CACHE_VERSION = 'terra-viva-v1.3.2';
const VERSION = CACHE_VERSION.replace('terra-viva-v', '');

const STATIC_ASSETS = [
  '/index.html',
  '/info.html',
  '/manifest.json',
  // Con la versione nell'indirizzo (come in main.js) un codice nuovo non riceve mai dati vecchi
  `/data/climate-data.json?v=${VERSION}`,
  `/data/fallback-texts.json?v=${VERSION}`,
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

// Salva una copia e tiene vivo il worker fino a scrittura finita. Entrano solo
// risposte complete: Cache Storage rifiuta le 206.
const save = (event, key, response) => {
  if (response.status !== 200) return;
  const copy = response.clone();
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.put(key, copy)).catch(() => {})
  );
};

// Install: cache static assets.
// NIENTE skipWaiting automatico: il nuovo SW resta in "waiting" finché la
// pagina non lo autorizza (messaggio SKIP_WAITING). Così un aggiornamento non
// prende mai il controllo a metà di una performance.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      console.log('[SW] Caching static assets');
      // no-cache: i file senza hash si riconvalidano, mai una copia HTTP vecchia
      await cache.addAll(STATIC_ASSETS.map((url) => new Request(url, { cache: 'no-cache' })));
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
    ).then(() => self.clients.claim())
  );
});

// Fetch strategy
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Solo GET intere: il video chiede intervalli (Range) e passa dalla rete
  if (event.request.method !== 'GET' || event.request.headers.has('range')) return;

  // Gemini API: network-only (generative, non cacheable)
  if (url.hostname === 'generativelanguage.googleapis.com') {
    event.respondWith(fetch(event.request));
    return;
  }

  // Google Fonts: stale-while-revalidate
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      fromCache(event.request, { ignoreVary: true }).then((cached) => {
        const fetched = fetch(event.request).then((response) => {
          save(event, event.request, response);
          return response;
        }).catch(() => cached || Response.error());
        event.waitUntil(fetched);
        return cached || fetched;
      })
    );
    return;
  }

  // Pagine: network-first, chi apre l'opera con la rete trova sempre l'ultima
  // versione. Senza rete si legge la copia salvata all'installazione, ogni
  // pagina sotto il suo indirizzo ('/' e '/index.html' sono la stessa). Le
  // visite online non la riscrivono, così l'index in cache e i suoi script
  // restano della stessa versione. Un indirizzo sconosciuto ricade sull'app.
  const isNavigation = url.origin === self.location.origin
    && (event.request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html');
  if (isNavigation) {
    const pageKey = url.pathname === '/' ? '/index.html' : url.pathname;
    event.respondWith(
      fetch(event.request)
        .catch(async () => (await fromCache(pageKey)) || fromCache('/index.html'))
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
        save(event, event.request, response);
        return response;
      }).catch(() => Response.error());
    })
  );
});
