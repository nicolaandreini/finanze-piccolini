// Statistiche pure. Importi in centesimi, date 'YYYY-MM-DD', mesi 'YYYY-MM'.

const month = tx => tx.date.slice(0, 7);
const sum = (arr, f = x => x.cents) => arr.reduce((a, x) => a + f(x), 0);

export const live = txs => txs.filter(t => !t.deleted);
export const inRange = (txs, from, to) => live(txs).filter(t => t.date >= from && t.date <= to);
const inMonth = (txs, m) => live(txs).filter(t => month(t) === m);

export function totals(txs) {
  const l = live(txs);
  const i = sum(l.filter(t => t.type === 'in')), o = sum(l.filter(t => t.type === 'out'));
  return { in: i, out: o, net: i - o };
}

export const savingsRate = t => (t.in === 0 ? null : (t.in - t.out) / t.in);

export function addMonths(m, n) {
  const k = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + n;
  return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`;
}

function group(items, key) {
  const g = new Map();
  for (const x of items) g.set(key(x), (g.get(key(x)) || 0) + x.cents);
  return [...g].sort((a, b) => b[1] - a[1]);
}

export function byCategory(txs, type) {
  const l = live(txs).filter(t => t.type === type);
  return group(l, t => t.cat).map(([cat, cents]) => ({
    cat, cents,
    subs: group(l.filter(t => t.cat === cat), t => t.sub).map(([sub, cents]) => ({ sub, cents })),
  }));
}

export function monthlySeries(txs, from, to) {
  const out = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push({ month: m, ...totals(inMonth(txs, m)) });
  return out;
}

export const extraCats = cats => new Set(cats.filter(c => c.extraordinary).map(c => c.name));

// I mesi completi prima di `m`, senza andare prima del primo mese con dati.
function window(txs, m, n) {
  const l = live(txs);
  if (!l.length) return [];
  const first = l.reduce((a, t) => (month(t) < a ? month(t) : a), '9999-99');
  const w = [];
  for (let i = n; i >= 1; i--) { const k = addMonths(m, -i); if (k >= first) w.push(k); }
  return w;
}

const outByCat = (txs, extra) => Object.fromEntries(group(txs.filter(t => t.type === 'out' && !extra.has(t.cat)), t => t.cat));

export function categoryAverages(txs, m, extra, n = 6) {
  const w = window(txs, m, n);
  if (!w.length) return {};
  const set = new Set(w);
  const sums = outByCat(live(txs).filter(t => set.has(month(t))), extra);
  return Object.fromEntries(Object.entries(sums).map(([c, v]) => [c, Math.round(v / w.length)]));
}

export function deviations(txs, m, extra, { pct = 0.2, minCents = 3000 } = {}) {
  const avg = categoryAverages(txs, m, extra);
  const cur = outByCat(inMonth(txs, m), extra);
  return [...new Set([...Object.keys(avg), ...Object.keys(cur)])]
    .map(cat => {
      const cents = cur[cat] || 0, a = avg[cat] || 0, diff = cents - a;
      return { cat, cents, avg: a, diff, pct: a ? diff / a : null };
    })
    .filter(d => Math.abs(d.diff) >= minCents && Math.abs(d.diff) >= pct * d.avg)
    .sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff));
}

export function budgetStatus(txs, m, budgets, extra) {
  const cur = outByCat(inMonth(txs, m), extra);
  return Object.entries(budgets).filter(([cat]) => !extra.has(cat)).map(([cat, budget]) => {
    const spent = cur[cat] || 0, ratio = spent / budget;
    return { cat, spent, budget, ratio, level: ratio > 1 ? 'over' : ratio >= 0.8 ? 'warn' : 'ok' };
  });
}

export function magicNet(txs, cat = 'Magic') {
  const t = totals(live(txs).filter(x => x.cat === cat));
  return { spent: t.out, earned: t.in, net: t.net };
}

export function cumulativeNet(txs, cat = 'Magic') {
  const l = live(txs).filter(x => x.cat === cat);
  const months = [...new Set(l.map(month))].sort();
  let run = 0;
  return months.map(m => ({ month: m, net: (run += totals(l.filter(t => month(t) === m)).net) }));
}

export function avgMonthlySaving(txs, m, n = 6) {
  const w = window(txs, m, n);
  return w.length ? Math.round(sum(w, k => totals(inMonth(txs, k)).net) / w.length) : 0;
}

export function goalEta(goal, avgSaving, m) {
  const left = goal.targetCents - goal.savedCents;
  if (left <= 0) return m;
  if (avgSaving <= 0) return null;
  return addMonths(m, Math.ceil(left / avgSaving));
}

export function dueRecurring(recurring, txs, today) {
  const done = new Set(inMonth(txs, today.slice(0, 7)).map(t => t.recurringId).filter(Boolean));
  const day = Number(today.slice(8, 10));
  return recurring.filter(r => r.active && !r.deleted && r.day <= day && !done.has(r.id));
}

export function search(txs, { text, cat, from, to, min, max } = {}) {
  const q = text?.trim().toLowerCase();
  return live(txs)
    .filter(t => (!q || `${t.desc} ${t.sub}`.toLowerCase().includes(q))
      && (!cat || t.cat === cat) && (!from || t.date >= from) && (!to || t.date <= to)
      && (min == null || t.cents >= min) && (max == null || t.cents <= max))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function monthSummary(txs, m, cats) {
  const extra = extraCats(cats), cur = inMonth(txs, m), t = totals(cur);
  return {
    ...t,
    rate: savingsRate(t),
    topGrowth: deviations(txs, m, extra).filter(d => d.diff > 0).slice(0, 3),
    magic: magicNet(cur),
    extraordinary: cur.filter(x => extra.has(x.cat)),
  };
}

export const snapshotTotal = s =>
  [...Object.values(s.balances || {}), ...Object.values(s.legacy || {})].reduce((a, b) => a + b, 0);

export const wealthSeries = snaps =>
  live(snaps).map(s => ({ month: s.id, total: snapshotTotal(s) })).sort((a, b) => (a.month < b.month ? -1 : 1));

export function wealthDelta(series, m) {
  const at = k => [...series].reverse().find(s => s.month <= k);
  const cur = at(m);
  const cmp = k => { const p = cur && at(k); return p ? [cur.total - p.total, p.month] : [null, null]; };
  const [vsPrevMonth, prevMonth] = cmp(addMonths(m, -1)), [vsPrevYear, prevYear] = cmp(addMonths(m, -12));
  return { vsPrevMonth, prevMonth, vsPrevYear, prevYear };
}
