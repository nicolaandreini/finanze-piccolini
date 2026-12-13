// Ponte verso Yahoo Finance per l'app (Yahoo non risponde ai browser di altri siti).
// Solo GET /chart?s=SIMBOLO: storico settimanale di 5 anni ridotto a {s, ccy, price, t[], c[]}, in cache 6 ore.
const ORIGINS = ['https://nicolaandreini.github.io', 'http://localhost:8765'];
const SYMBOL = /^[A-Z0-9.=^-]{1,20}$/;

export default {
  async fetch(req, env, ctx) {
    const origin = req.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0], Vary: 'Origin' };
    const url = new URL(req.url), s = url.searchParams.get('s') || '';
    if (req.method !== 'GET' || url.pathname !== '/chart' || !SYMBOL.test(s)) return new Response('Richiesta non valida', { status: 400, headers: cors });

    const key = new Request(`https://cache.local/chart/${s}`), cache = caches.default;
    let res = await cache.match(key);
    if (!res) {
      const y = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=5y&interval=1wk`,
        { headers: { 'User-Agent': 'Mozilla/5.0' } });
      const r = y.ok ? (await y.json()).chart?.result?.[0] : null;
      if (!r) return new Response(`Yahoo ${y.status}`, { status: 502, headers: cors });
      const body = { s, ccy: r.meta.currency, price: r.meta.regularMarketPrice, t: r.timestamp || [], c: r.indicators?.quote?.[0]?.close || [] };
      res = new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=21600' } });
      ctx.waitUntil(cache.put(key, res.clone()));
    }
    return new Response(res.body, { headers: { 'Content-Type': 'application/json', ...cors } });
  },
};
