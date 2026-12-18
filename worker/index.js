// Ponte verso Yahoo Finance per l'app (Yahoo non risponde ai browser di altri siti).
// Solo GET /chart?s=SIMBOLO: storico settimanale di 5 anni {t[], c[]} e giornaliero di 2 anni d: {t[], c[]}, con {s, ccy, price}; in cache 1 ora.
const ORIGINS = ['https://nicolaandreini.github.io', 'http://localhost:8765'];
const SYMBOL = /^[A-Z0-9.=^-]{1,20}$/;

export default {
  async fetch(req, env, ctx) {
    const origin = req.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0], Vary: 'Origin' };
    const url = new URL(req.url), s = url.searchParams.get('s') || '';
    if (req.method !== 'GET' || url.pathname !== '/chart' || !SYMBOL.test(s)) return new Response('Richiesta non valida', { status: 400, headers: cors });

    const key = new Request(`https://cache.local/chart2/${s}`), cache = caches.default;
    let res = await cache.match(key);
    if (!res) {
      const get = q => fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?${q}`, { headers: { 'User-Agent': 'Mozilla/5.0' } })
        .then(async y => ({ status: y.status, r: y.ok ? (await y.json()).chart?.result?.[0] : null }));
      const [w, d] = await Promise.all([get('range=5y&interval=1wk'), get('range=2y&interval=1d')]);
      const r = w.r;
      if (!r) return new Response(`Yahoo ${w.status}`, { status: 502, headers: cors });
      const tc = x => ({ t: x?.timestamp || [], c: x?.indicators?.quote?.[0]?.close || [] });
      const body = { s, ccy: r.meta.currency, price: r.meta.regularMarketPrice, ...tc(r), d: tc(d.r) };
      res = new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=3600' } });
      ctx.waitUntil(cache.put(key, res.clone()));
    }
    return new Response(res.body, { headers: { 'Content-Type': 'application/json', ...cors } });
  },
};
