// Offline: l'app (e le librerie) dalla cache; Firebase e cambio sempre dalla rete.
const CACHE = 'finanze-v10';
const SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/apple-touch-icon.png',
  'js/app.js', 'js/ui.js', 'js/db.js', 'js/store.js', 'js/stats.js', 'js/money.js', 'js/defaults.js', 'js/firebase-config.js', 'js/rate.js', 'js/screens/common.js', 'js/screens/add.js', 'js/screens/list.js', 'js/screens/home.js', 'js/screens/analisi.js', 'js/screens/patrimonio.js', 'js/screens/magic.js', 'js/screens/straordinarie.js', 'js/screens/riepilogo.js', 'js/screens/obiettivi.js', 'js/screens/ricorrenti.js', 'js/screens/impostazioni.js', 'js/backup.js', 'js/invest.js', 'js/prices.js', 'js/screens/investimenti.js', 'js/help-invest.js', 'js/screens/inv-common.js', 'js/screens/inv-panoramica.js', 'js/screens/inv-ribilancia.js', 'js/screens/inv-costi.js', 'js/screens/inv-futuro.js', 'js/acwi.js', 'js/screens/inv-esposizione.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.6.1/dist/chart.umd.min.js',
  'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js',
  'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

// File dell'app: prima la rete (sempre l'ultima versione), la cache solo offline.
// Librerie da CDN: hanno la versione nell'indirizzo, quindi prima la cache.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const own = url.origin === location.origin;
  const lib = url.host === 'cdn.jsdelivr.net' || url.host === 'cdn.sheetjs.com'
    || (url.host === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'));
  if (e.request.method !== 'GET' || !(own || lib) || url.pathname.endsWith('demo-data.json')) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = () => c.match(e.request, { ignoreSearch: true });
    if (lib) return (await hit()) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    try {
      const r = await fetch(e.request, { cache: 'no-cache' });
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch {
      return (await hit()) || Response.error();
    }
  }));
});
