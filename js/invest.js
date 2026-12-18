// Investimenti: calcoli puri. Importi in centesimi di euro; prezzi e quantità come numeri.

export const CLASSES = ['Mondo', 'Emergenti', 'Oro', 'Inflazione', 'Satellite'];
export const DEFAULT_INVEST = {
  monthlyCents: 100000,
  // isin vuoto = l'ETF con `buy: true` nella sua scheda (vedi vehicles); Satellite è un tetto: non si compra.
  targets: [{ cls: 'Mondo', pct: 60, isin: '' }, { cls: 'Emergenti', pct: 10, isin: '' }, { cls: 'Oro', pct: 10, isin: '' },
    { cls: 'Inflazione', pct: 5, isin: '' }, { cls: 'Satellite', pct: 15, isin: '' }],
  taxLosses: [],
  bandPct: 5, // soglia di tolleranza in punti percentuali
  feeCents: 500, // commissione per ordine
  proj: { monthlyCents: null, years: 15, rate: 0.06, raisePct: 0, inflation: 0.02, tax: true, ter: true, real: false, goalCents: 0 },
  diag: { firm: [5, 8], dev: [5, 10] }, // soglie giallo/rosso: peso di un'azienda (%), scarto dal mercato (punti)
};
// Config salvata + default; `proj` unito campo per campo (config vecchie non ce l'hanno).
export const withDefaults = saved => ({ ...DEFAULT_INVEST, ...saved, proj: { ...DEFAULT_INVEST.proj, ...saved?.proj },
  diag: { ...DEFAULT_INVEST.diag, ...saved?.diag } });

// "1.225,9" → 1225.9 · "41,9 $" → 41.9 · 8560.14 → 8560.14 · "-" → null
export function num(v) {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
  return s === '' || s === '-' || isNaN(Number(s)) ? null : Number(s);
}
const ccyOf = v => (/\$/.test(String(v)) ? 'USD' : /£/.test(String(v)) ? 'GBP' : 'EUR');
const KIND = { Azioni: 'azione', ETF: 'etf', 'ETC/ETN': 'etc' };

// Righe dell'export del deposito (sheet_to_json con header: 1) → posizioni e liquidità.
export function parseBankRows(rows) {
  const positions = [];
  let col = null, block = [], cashCents = null;
  for (const r of rows) {
    const first = String(r[0] ?? '').trim();
    if (r.some(c => String(c).trim() === 'ISIN')) {
      const h = r.map(c => String(c ?? '').trim());
      col = { isin: h.indexOf('ISIN'), qty: h.indexOf('Quantità'), avg: h.indexOf('Prezzo medio fiscale'),
        price: h.indexOf('Prezzo Mercato'), cost: h.findIndex(x => x.startsWith('Controvalore di carico')), value: h.indexOf('Controvalore €') };
      if (Object.values(col).some(i => i < 0)) throw new Error('Colonne non riconosciute nel file');
      block = [];
      continue;
    }
    if (first.startsWith('Totale') && col && block.length) {
      const kind = KIND[first.replace('Totale', '').trim()] || 'etf';
      for (const p of block) positions.push({ ...p, kind });
      col = null;
      continue;
    }
    if (first === 'Liquidità') { cashCents = Math.round(num(r.findLast(c => String(c ?? '').trim() !== '')) * 100); continue; }
    if (!col || !/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(String(r[col.isin] ?? '').trim())) continue;
    const qty = num(r[col.qty]), value = num(r[col.value]), cost = num(r[col.cost]);
    if (qty == null || value == null || cost == null) throw new Error(`Riga non valida: ${first}`);
    block.push({ isin: String(r[col.isin]).trim(), name: first, qty, avgPrice: num(r[col.avg]), price: num(r[col.price]),
      ccy: ccyOf(r[col.price]), costCents: Math.round(cost * 100), valueCents: Math.round(value * 100) });
  }
  if (!positions.length) throw new Error('Nessun titolo trovato: è l\'export del deposito?');
  return { positions, cashCents: cashCents ?? 0 };
}

const total = ps => ps.reduce((a, p) => a + p.valueCents, 0);
export const clsOf = (p, inst) => inst[p.isin]?.cls || (p.kind === 'azione' ? 'Satellite' : 'Da classificare');

// [{cls, cents, weight}] nell'ordine di CLASSES, poi le classi sconosciute.
export function byClass(positions, inst) {
  const m = new Map(CLASSES.map(c => [c, 0]));
  for (const p of positions) m.set(clsOf(p, inst), (m.get(clsOf(p, inst)) || 0) + p.valueCents);
  const t = total(positions) || 1;
  return [...m].map(([cls, cents]) => ({ cls, cents, weight: cents / t }));
}

// ETF da comprare per ogni classe: quello scelto, altrimenti quello segnato `buy` nelle schede.
export const vehicles = (targets, inst) =>
  targets.map(t => ({ ...t, isin: t.isin || Object.entries(inst).find(([, i]) => i.buy && i.cls === t.cls)?.[0] || '' }));

// Dove mettere il versamento: riempie i divari verso l'obiettivo (calcolato sul totale dopo il versamento),
// al massimo `maxOrders` ordini, quote intere. priceCents: {isin: prezzo di una quota in centesimi}.
export function suggest(amountCents, positions, inst, targets, priceCents, maxOrders = 2) {
  const cur = Object.fromEntries(byClass(positions, inst).map(c => [c.cls, c.cents]));
  const after = total(positions) + amountCents;
  const buyable = targets.filter(t => t.isin && priceCents[t.isin] > 0)
    .map(t => ({ ...t, gap: Math.max(0, (t.pct / 100) * after - (cur[t.cls] || 0)) }))
    .sort((a, b) => b.gap - a.gap).slice(0, maxOrders);
  const gaps = buyable.reduce((a, t) => a + t.gap, 0);
  const share = t => (gaps ? t.gap / gaps : t.pct / buyable.reduce((a, x) => a + x.pct, 0));
  const orders = buyable.map(t => ({ isin: t.isin, cls: t.cls, gap: t.gap, qty: Math.floor((amountCents * share(t)) / priceCents[t.isin]) }));
  let rest = amountCents - orders.reduce((a, o) => a + o.qty * priceCents[o.isin], 0);
  for (const o of orders) while (rest >= priceCents[o.isin]) { o.qty++; rest -= priceCents[o.isin]; } // il resto va al divario più grande
  return { orders: orders.filter(o => o.qty > 0).map(o => ({ ...o, cents: o.qty * priceCents[o.isin] })), restCents: rest };
}

// Esposizione "dentro" gli ETF: inst[isin].sectors / .regions sono frazioni che sommano a 1.
export function lookThrough(positions, inst, key) {
  const m = new Map();
  for (const p of positions) {
    const w = inst[p.isin]?.[key] || { 'Non noto': 1 };
    for (const [k, f] of Object.entries(w)) m.set(k, (m.get(k) || 0) + p.valueCents * f);
  }
  const t = total(positions) || 1;
  return [...m].map(([name, c]) => ({ name, weight: c / t })).sort((a, b) => b.weight - a.weight);
}

export function weightedTer(positions, inst) {
  const known = positions.filter(p => inst[p.isin]?.ter != null);
  const ter = known.reduce((a, p) => a + p.valueCents * inst[p.isin].ter, 0) / (total(known) || 1);
  return { ter, annualCents: Math.round(total(known) * ter), unknown: positions.length - known.length };
}

// ETF che replicano lo stesso indice.
export function overlaps(positions, inst) {
  const g = new Map();
  for (const p of positions) { const i = inst[p.isin]?.index; if (i) g.set(i, [...(g.get(i) || []), p.name]); }
  return [...g].filter(([, n]) => n.length > 1).map(([index, names]) => ({ index, names }));
}

// Fisco italiano: guadagni ETF = redditi di capitale (le minus non li compensano);
// azioni ed ETC = redditi diversi (compensabili con le minus, che scadono dopo 4 anni).
export function taxBuckets(positions) {
  const b = { etfGain: 0, diversiGain: 0, diversiLoss: 0 };
  for (const p of positions) {
    const g = p.valueCents - p.costCents;
    if (p.kind === 'etf') b.etfGain += g; else if (g >= 0) b.diversiGain += g; else b.diversiLoss += g;
  }
  return b;
}
export const lossExpiry = year => year + 4; // usabili fino al 31/12 del quarto anno successivo

export function projection(valueCents, monthlyCents, years, rate) {
  const r = (1 + rate) ** (1 / 12) - 1, n = years * 12, g = (1 + r) ** n;
  return Math.round(valueCents * g + (r ? (monthlyCents * (g - 1)) / r : monthlyCents * n));
}

// Settimana (lunedì UTC, con margine di 12 h per i fusi delle borse) come chiave comune tra mercati diversi.
export const weekKey = t => Math.floor((t + 3.5 * 86400) / 604800);

// Giorno di borsa: +3 h perché Yahoo data il cambio alle 23 UTC del giorno prima d'estate.
export const dayKey = t => Math.floor(t / 86400 + 1 / 8);

// Grafico Yahoo ridotto ({ccy, t[], c[]}) → Map settimana (o `key`) → chiusura in euro. eurusd: Map con la stessa chiave → dollari per euro.
export function toWeekly(chart, eurusd, key = weekKey) {
  const m = new Map();
  chart.t.forEach((t, i) => {
    const k = key(t), c = chart.c[i];
    if (c == null) return;
    if (chart.ccy === 'EUR') m.set(k, c);
    else if (chart.ccy === 'USD' && eurusd?.get(k)) m.set(k, c / eurusd.get(k));
  });
  return m;
}

// Valore settimanale del portafoglio di OGGI sui prezzi passati: ogni titolo pesa quanto vale ora.
// weekly: {isin: Map}. I titoli senza storico restano fermi al valore attuale (contati in `missing`).
export function portfolioSeries(positions, weekly) {
  const withH = positions.filter(p => weekly[p.isin]?.size);
  if (!withH.length) return { series: [], missing: positions.length };
  const keys = [...weekly[withH[0].isin].keys()].filter(k => withH.every(p => weekly[p.isin].has(k))).sort((a, b) => a - b);
  if (!keys.length) return { series: [], missing: positions.length };
  const fixed = total(positions.filter(p => !withH.includes(p)));
  const series = keys.map(k => ({ week: k, cents: fixed + withH.reduce((a, p) => {
    const h = weekly[p.isin], last = h.get(keys.at(-1));
    return a + (p.valueCents * h.get(k)) / last;
  }, 0) }));
  return { series, missing: positions.length - withH.length };
}

// Volatilità annua (rendimenti settimanali) e calo massimo da un picco.
export function riskStats(values) {
  if (values.length < 10) return null;
  const r = values.slice(1).map((v, i) => v / values[i] - 1);
  const mean = r.reduce((a, x) => a + x, 0) / r.length;
  const vol = Math.sqrt(r.reduce((a, x) => a + (x - mean) ** 2, 0) / (r.length - 1)) * Math.sqrt(52);
  let peak = -Infinity, maxDd = 0;
  for (const v of values) { peak = Math.max(peak, v); maxDd = Math.min(maxDd, v / peak - 1); }
  return { vol, maxDd };
}

// Valute (stima): dall'area geografica; `currencies` nella scheda prevale (es. oro coperto dal cambio).
const REGION_CCY = { USA: 'Dollaro', Europa: 'Euro', Giappone: 'Yen', 'Altri sviluppati': 'Altre sviluppate',
  Cina: 'Emergenti', India: 'Emergenti', 'Altri emergenti': 'Emergenti', Oro: 'Dollaro', Obbligazioni: 'Obbligazioni (varie)' };
export function currencyExposure(positions, inst) {
  const m = new Map();
  for (const p of positions) {
    const i = inst[p.isin] || {};
    const w = i.currencies || Object.entries(i.regions || { 'Non noto': 1 }).reduce((a, [r, f]) => {
      const c = REGION_CCY[r] || 'Non nota';
      return { ...a, [c]: (a[c] || 0) + f };
    }, {});
    for (const [k, f] of Object.entries(w)) m.set(k, (m.get(k) || 0) + p.valueCents * f);
  }
  const t = total(positions) || 1;
  return [...m].map(([name, c]) => ({ name, weight: c / t })).sort((a, b) => b.weight - a.weight);
}

// Mesi di versamenti (prezzi fermi, nessun acquisto nella classe) perché una classe sopra obiettivo scenda
// a obiettivo+banda e a obiettivo. tgt: {cls: frazione}. null = mai (versamento 0).
export function catchUp(classes, tgt, totalCents, monthlyCents, bandPct) {
  const months = (cents, w) => (cents / w <= totalCents ? 0 : monthlyCents > 0 ? Math.ceil((cents / w - totalCents) / monthlyCents) : null);
  return classes.filter(c => tgt[c.cls] != null && c.weight > tgt[c.cls]).map(c => ({
    cls: c.cls, weight: c.weight, target: tgt[c.cls],
    toBand: months(c.cents, tgt[c.cls] + bandPct / 100), toTarget: months(c.cents, tgt[c.cls]),
  }));
}

// Classi (tranne Satellite) con più titoli: su quale versare, quali lasciare fermi, e se uno fermo sullo stesso indice costa meno.
export function doubles(positions, inst, targets) {
  const out = [];
  for (const cls of CLASSES.filter(c => c !== 'Satellite')) {
    const ps = positions.filter(p => clsOf(p, inst) === cls).sort((a, b) => b.valueCents - a.valueCents);
    if (ps.length < 2) continue;
    const keep = targets.find(t => t.cls === cls)?.isin || ps[0].isin;
    const ter = isin => inst[isin]?.ter ?? null;
    const others = ps.filter(p => p.isin !== keep).map(p => ({ isin: p.isin, ter: ter(p.isin) }));
    const idx = inst[keep]?.index; // sostituto solo se replica lo stesso indice
    const best = others.filter(o => o.ter != null && idx && inst[o.isin]?.index === idx).sort((a, b) => a.ter - b.ter)[0];
    out.push({ cls, keep, others, cheaper: best && ter(keep) != null && best.ter < ter(keep) ? best.isin : null });
  }
  return out;
}

// Tenere un ETF o venderlo (tassa 26% sul guadagno + 2 commissioni) e passare a uno con TER più basso.
// Netti dopo la tassa finale; breakEven = primo anno (1..30) in cui cambiare rende almeno quanto tenere.
export function switchCompare({ valueCents: V, costCents, ter, altTer, feeCents, rate, years }) {
  const taxNow = Math.round(TAX * Math.max(0, V - costCents)), basis = V - taxNow - 2 * feeCents;
  const net = (v, b) => v - TAX * Math.max(0, v - b);
  const keep = y => net(V * (1 + rate - ter) ** y, costCents), sw = y => net(basis * (1 + rate - altTer) ** y, basis);
  let breakEven = null;
  for (let y = 1; y <= 30 && breakEven == null; y++) if (sw(y) >= keep(y)) breakEven = y;
  const k = Math.round(keep(years)), s = Math.round(sw(years));
  return { keepCents: k, switchCents: s, diffCents: s - k, taxNowCents: taxNow, breakEven };
}
const TAX = 0.26;

// TER medio anno per anno versando sui veicoli dell'obiettivo (prezzi fermi). Anno 0 = oggi.
export function futureTer(positions, inst, targets, monthlyCents, years) {
  const known = positions.filter(p => inst[p.isin]?.ter != null);
  const veh = targets.filter(t => t.isin && inst[t.isin]?.ter != null);
  const pcts = veh.reduce((a, t) => a + t.pct, 0);
  let cents = total(known), cost = known.reduce((a, p) => a + p.valueCents * inst[p.isin].ter, 0);
  const yearTer = pcts ? veh.reduce((a, t) => a + (t.pct / pcts) * inst[t.isin].ter, 0) : 0;
  const add = pcts ? 12 * monthlyCents : 0;
  return Array.from({ length: years + 1 }, (_, year) => {
    const r = { year, ter: cents ? cost / cents : 0 };
    cents += add; cost += add * yearTer;
    return r;
  });
}

// Proiezione mese per mese. o: {startCents, basisCents, monthlyCents, years, rate, raisePct, inflation, ter, tax, real}.
// Versamento a fine mese, cresce di raisePct ogni 12 mesi. growth(m) = fattore del mese m.
function simulate(o, growth) {
  let v = o.startCents, paid = o.basisCents;
  const rows = [{ year: 0, paid, value: v }];
  for (let m = 0; m < o.years * 12; m++) {
    const c = o.monthlyCents * (1 + o.raisePct) ** Math.floor(m / 12);
    v = v * growth(m) + c; paid += c;
    if (m % 12 === 11) rows.push({ year: (m + 1) / 12, paid, value: v });
  }
  return rows;
}
// Valore se si vendesse quell'anno: tassa 26% sul guadagno, poi in euro di oggi se `real`.
const netRow = (o, { year, paid, value }) => {
  const d = o.real ? (1 + o.inflation) ** year : 1, v = o.tax ? value - TAX * Math.max(0, value - paid) : value;
  return { year, paidCents: Math.round(paid / d), valueCents: Math.round(v / d) };
};
export function projectPath(o) {
  const g = (1 + o.rate - o.ter) ** (1 / 12);
  return simulate(o, () => g).map(r => netRow(o, r));
}

// Scenari: rendimenti mensili lognormali con la stessa media della proiezione; seme fisso = risultati stabili.
export function monteCarlo({ vol, goalCents = 0, paths = 1000, seed = 1, ...o }) {
  let s = seed;
  const rand = () => { // mulberry32
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const sd = vol / Math.sqrt(12), mu = Math.log(1 + o.rate - o.ter) / 12 - sd ** 2 / 2;
  const byYear = Array.from({ length: o.years + 1 }, () => []);
  for (let k = 0; k < paths; k++) {
    const rows = simulate(o, () => Math.exp(mu + sd * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())));
    rows.forEach((r, y) => byYear[y].push(netRow(o, r).valueCents));
  }
  return byYear.map((vs, year) => {
    vs.sort((a, b) => a - b);
    const q = f => vs[Math.floor(f * (vs.length - 1))];
    return { year, p10: q(0.1), p50: q(0.5), p90: q(0.9), above: goalCents ? vs.filter(v => v >= goalCents).length / vs.length : 0 };
  });
}

// Ultime `weeks` settimane di una serie [{week, cents}]: ribasata a 100, rendimento annuo composto, rischio.
export function periodStats(series, weeks) {
  const s = series.slice(-weeks);
  if (s.length < 10) return null;
  const first = s[0].cents, last = s.at(-1).cents;
  return { base: s.map(x => ({ week: x.week, v: (x.cents / first) * 100 })), cagr: (last / first) ** (52 / (s.length - 1)) - 1, ...riskStats(s.map(x => x.cents)) };
}

// Settimana stimata dell'acquisto: quando il prezzo era vicino al prezzo di carico medio (entro 2%: la settimana di mezzo; se mai, la più vicina).
// weekly: Map settimana → € (anche di un altro listino dello stesso indice: conta solo il rapporto con l'ultimo prezzo).
// shortcut: un solo acquisto per titolo al prezzo medio; con l'elenco delle operazioni della banca sarebbe esatto.
export function buyWeek(p, weekly) {
  const h = [...weekly], last = h.at(-1)?.[1], r = p.costCents / p.valueCents;
  if (!last || !r) return null;
  const d = h.map(([k, c]) => [k, Math.abs(c / last / r - 1)]), near = d.filter(x => x[1] <= 0.02);
  return near.length ? near[near.length >> 1][0] : d.reduce((a, x) => (x[1] < a[1] ? x : a))[0];
}

// Portafoglio ricostruito: ogni titolo entra dalla chiave from[isin] con tutte le quote, pagate al prezzo di carico.
// prices: {isin: Map chiave → €}. → [{week, cents, invested, idx}]; idx = rendimento composto che non conta i versamenti.
export function realSeries(positions, prices, from) {
  const P = positions.filter(p => prices[p.isin]?.size && from[p.isin] != null).map(p => ({ p, h: prices[p.isin], last: [...prices[p.isin].values()].at(-1) }));
  const keys = [...new Set(P.flatMap(x => [...x.h.keys()]))].sort((a, b) => a - b);
  const px = {}, val = held => held.reduce((a, x) => a + (x.p.valueCents * px[x.p.isin]) / x.last, 0), out = [];
  let idx = 1, prev = null;
  for (const k of keys) {
    for (const x of P) if (x.h.has(k)) px[x.p.isin] = x.h.get(k);
    if (prev) idx *= val(prev.held) / prev.cents; // solo i titoli che c'erano già: i nuovi acquisti non sono rendimento
    const held = P.filter(x => from[x.p.isin] <= k && px[x.p.isin]);
    if (!held.length) continue;
    prev = { held, cents: val(held) };
    out.push({ week: k, cents: prev.cents, invested: held.reduce((a, x) => a + x.p.costCents, 0), idx });
  }
  return out;
}

// Variazione dall'ultimo punto con chiave <= `since` all'ultimo: % senza i versamenti, euro guadagnati (versamenti tolti). null se la serie non arriva così indietro.
export function realChange(series, since) {
  const b = series.findLast(x => x.week <= since), l = series.at(-1);
  return b && b !== l ? { pct: l.idx / b.idx - 1, cents: Math.round(l.cents - b.cents - (l.invested - b.invested)) } : null;
}
// Un indice (Map chiave → €) come serie per realChange.
export const indexSeries = m => [...m].map(([week, c]) => ({ week, cents: c, invested: 0, idx: c }));

// Gli stessi versamenti della serie ricostruita, messi nell'indice (Map chiave → €) le stesse settimane.
export function sameFlows(series, bench) {
  let units = 0, inv = 0, b;
  return series.map(s => {
    b = bench.get(s.week) ?? b;
    if (b) { units += (s.invested - inv) / b; inv = s.invested; }
    return { week: s.week, cents: b ? units * b : null };
  });
}

// Portafoglio [{week, cents}] e benchmark (Map settimana → €) sulle sole settimane in comune.
export function alignSeries(series, bench) {
  const mine = series.filter(s => bench.has(s.week));
  return { mine, bench: mine.map(s => ({ week: s.week, cents: bench.get(s.week) })) };
}

// --- Esposizione: quanto il portafoglio è omogeneo rispetto al mercato (bench = {countries, sectors, regions}) ---
const NON_EQUITY = new Set(['Oro', 'Obbligazioni']);
const toMix = (m, t) => [...m].map(([name, c]) => ({ name, weight: c / t })).sort((a, b) => b.weight - a.weight);

// Come lookThrough, ma solo la parte in azioni (oro e obbligazioni fuori), riportata a 1.
export function equityMix(positions, inst, key) {
  const m = new Map();
  for (const p of positions) {
    for (const [k, f] of Object.entries(inst[p.isin]?.[key] || { 'Non noto': 1 })) {
      if (!NON_EQUITY.has(k)) m.set(k, (m.get(k) || 0) + p.valueCents * f);
    }
  }
  const t = [...m.values()].reduce((a, c) => a + c, 0);
  return t ? toMix(m, t) : [];
}

export const toCurrency = regionMix => {
  const m = new Map();
  for (const r of regionMix) { const c = REGION_CCY[r.name] || 'Non nota'; m.set(c, (m.get(c) || 0) + r.weight); }
  return toMix(m, 1);
};

// Scarti dal mercato sulla parte nota (senza "Non noto", riportata a 1), dal più grande.
export function deviations(mix, bench) {
  const known = mix.filter(x => x.name !== 'Non noto'), t = known.reduce((a, x) => a + x.weight, 0);
  if (!t) return [];
  const mine = Object.fromEntries(known.map(x => [x.name, x.weight / t]));
  return [...new Set([...Object.keys(mine), ...Object.keys(bench)])]
    .map(name => ({ name, mine: mine[name] || 0, bench: bench[name] || 0, diff: (mine[name] || 0) - (bench[name] || 0) }))
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
}

// Singole aziende sommando ETF e azioni dirette, sul portafoglio intero. covered = quota coperta dai titoli noti.
export function firmLookThrough(positions, inst) {
  const m = new Map(), t = total(positions) || 1;
  let covered = 0;
  for (const p of positions) {
    for (const [name, f] of Object.entries(inst[p.isin]?.holdings || {})) {
      const r = m.get(name) || { name, weight: 0, via: [] };
      r.weight += (p.valueCents * f) / t;
      r.via.push(p.isin);
      m.set(name, r);
      covered += (p.valueCents * f) / t;
    }
  }
  return { rows: [...m.values()].sort((a, b) => b.weight - a.weight), covered };
}

// Coppie di ETF (indici diversi): somma dei pesi minimi dei titoli in comune. partial = elenco titoli incompleto.
export function etfOverlaps(positions, inst) {
  const etf = positions.filter(p => p.kind !== 'azione' && inst[p.isin]?.holdings);
  const out = [], seen = new Set();
  etf.forEach((a, i) => etf.slice(i + 1).forEach(b => {
    const A = inst[a.isin], B = inst[b.isin];
    if (A.index && A.index === B.index) return; // stesso indice: lo dice già "Semplifica doppioni"
    const key = [A.index || a.isin, B.index || b.isin].sort().join('|'); // una coppia per indice, non per ogni ETF che lo replica
    if (seen.has(key)) return;
    seen.add(key);
    const overlap = Object.entries(A.holdings).reduce((s, [n, w]) => s + Math.min(w, B.holdings[n] || 0), 0);
    if (overlap > 0) out.push({ a: a.isin, b: b.isin, overlap, partial: !(A.holdingsFull && B.holdingsFull) });
  }));
  return out.sort((x, y) => y.overlap - x.overlap);
}

// Indicatore di rischio dei KID (1-7) pesato per valore; dist e unknownWeight sul portafoglio intero.
export function weightedSri(positions, inst) {
  const t = total(positions) || 1, dist = {};
  let sum = 0, known = 0;
  for (const p of positions) {
    const r = inst[p.isin]?.sri;
    if (!r) continue;
    dist[r] = (dist[r] || 0) + p.valueCents / t;
    sum += r * p.valueCents; known += p.valueCents;
  }
  return { avg: known ? sum / known : null, dist, unknownWeight: 1 - known / t };
}

const sqErr = (positions, inst, bench) => ['countries', 'sectors']
  .reduce((s, k) => s + deviations(equityMix(positions, inst, k), bench[k]).reduce((a, d) => a + d.diff ** 2, 0), 0);

// Quale ETF da comprare (non Satellite, con azioni dentro) rende il portafoglio più simile al mercato col prossimo versamento.
export function bestContribution({ positions, inst, bench, targets, amountCents }) {
  return targets.filter(t => t.isin && t.cls !== 'Satellite' && equityMix([{ isin: t.isin, valueCents: 1 }], inst, 'countries').length)
    .map(t => ({ isin: t.isin, cls: t.cls, score: sqErr([...positions, { isin: t.isin, valueCents: amountCents }], inst, bench) }))
    .sort((a, b) => a.score - b.score);
}

export const OVERLAP = [0.3, 0.5], CRUMB = 0.01, CRUMBS = [3, 8];
const level = (x, [warn, bad], strict = true) => (strict ? (x > bad ? 'bad' : x > warn ? 'warn' : 'ok') : (x >= bad ? 'bad' : x >= warn ? 'warn' : 'ok'));

// Sei controlli col semaforo. diag = {firm: [%, %], dev: [punti, punti]}.
export function diagnose({ positions, inst, bench, diag }) {
  const pts = ([a, b]) => [a / 100 + 1e-9, b / 100 + 1e-9]; // 5 punti = 0,05 esatto: ancora verde
  const dev = (mix, b) => deviations(mix, b)[0];
  const devCheck = (key, d) => ({ key, level: d ? level(Math.abs(d.diff), pts(diag.dev)) : 'ok', worst: d || null });
  const firm = firmLookThrough(positions, inst).rows[0], ov = etfOverlaps(positions, inst)[0];
  const t = total(positions) || 1, crumbs = positions.filter(p => p.valueCents / t < CRUMB);
  return [
    { key: 'aziende', level: firm ? level(firm.weight, pts(diag.firm)) : 'ok', worst: firm || null },
    devCheck('paesi', dev(equityMix(positions, inst, 'countries'), bench.countries)),
    devCheck('settori', dev(equityMix(positions, inst, 'sectors'), bench.sectors)),
    devCheck('valute', dev(toCurrency(equityMix(positions, inst, 'regions')), Object.fromEntries(toCurrency(Object.entries(bench.regions).map(([name, weight]) => ({ name, weight }))).map(x => [x.name, x.weight])))),
    { key: 'sovrapposizioni', level: ov ? level(ov.overlap, OVERLAP, false) : 'ok', worst: ov || null },
    { key: 'briciole', level: level(crumbs.length, CRUMBS, false), worst: { count: crumbs.length, isins: crumbs.map(p => p.isin) } },
  ];
}
