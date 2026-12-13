// Prezzi e storico da Yahoo attraverso il Worker (worker/index.js). Restano in memoria finché l'app è aperta.
import { toWeekly, weekKey } from './invest.js';

export const BENCH = 'EUNL.DE'; // iShares Core MSCI World in euro: il riferimento del confronto
export const WORKER = 'https://finanze-prezzi.nicola-andreini4.workers.dev';
const memo = new Map();
const chartOf = s => {
  if (!memo.has(s)) memo.set(s, fetch(`${WORKER}/chart?s=${encodeURIComponent(s)}`).then(r => (r.ok ? r.json() : null))
    .catch(() => null).then(x => x || (memo.delete(s), null))); // fallito: si riprova alla prossima apertura
  return memo.get(s);
};

// → { price: {isin: € per quota}, weekly: {isin: Map settimana → €}, bench: Map settimana → € (vuota se manca) }. Titoli senza simbolo o non trovati: assenti.
export async function loadMarket(positions, inst) {
  const fx = await chartOf('EURUSD=X');
  const eurusd = new Map((fx?.t || []).map((t, i) => [weekKey(t), fx.c[i]]).filter(([, c]) => c));
  const toEur = (c, ccy) => (ccy === 'EUR' ? c : ccy === 'USD' && fx?.price ? c / fx.price : null);
  const price = {}, weekly = {};
  const b = await chartOf(BENCH), bench = b ? toWeekly(b, eurusd) : new Map();
  await Promise.all(positions.map(async p => {
    const i = inst[p.isin] || {};
    const [live, hist] = await Promise.all([i.symbol && chartOf(i.symbol), (i.histSymbol || i.symbol) && chartOf(i.histSymbol || i.symbol)]);
    const e = live && toEur(live.price, live.ccy);
    if (e) price[p.isin] = e;
    if (hist) weekly[p.isin] = toWeekly(hist, eurusd);
  }));
  return { price, weekly, bench };
}
