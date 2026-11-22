// Offline: l'app (e le librerie) dalla cache; Firebase e cambio sempre dalla rete.
const CACHE = 'finanze-v4';
const SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/apple-touch-icon.png',
  'js/app.js', 'js/ui.js', 'js/db.js', 'js/store.js', 'js/stats.js', 'js/money.js', 'js/defaults.js', 'js/firebase-config.js', 'js/rate.js', 'js/screens/common.js', 'js/screens/add.js', 'js/screens/list.js', 'js/screens/home.js', 'js/screens/analisi.js', 'js/screens/patrimonio.js', 'js/screens/magic.js', 'js/screens/straordinarie.js', 'js/screens/riepilogo.js', 'js/screens/obiettivi.js', 'js/screens/ricorrenti.js', 'js/screens/impostazioni.js', 'js/backup.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.6.1/dist/chart.umd.min.js',
  'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js',
  'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

// Stale-while-revalidate per i file dell'app: si apre subito, si aggiorna in background.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const mine = url.origin === location.origin || url.host === 'cdn.jsdelivr.net' || url.host === 'cdn.sheetjs.com'
    || (url.host === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'));
  if (e.request.method !== 'GET' || !mine || url.pathname.endsWith('demo-data.json')) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
