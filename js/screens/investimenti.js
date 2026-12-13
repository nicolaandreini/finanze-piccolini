// Investimenti: riquadro del valore, linguette e dati comuni; ogni linguetta sta in inv-<nome>.js.
import { route, esc, sheet, toast, today, dateIt, refresh, go } from '../ui.js';
import { all, put } from '../db.js';
import { formatEuro } from '../money.js';
import { signed } from './common.js';
import { loadMarket } from '../prices.js';
import { XLSX_URL } from '../backup.js';
import { HELP } from '../help-invest.js';
import * as I from '../invest.js';
import { help, pct1, invest, saveInvest } from './inv-common.js';
import * as panoramica from './inv-panoramica.js';
import * as ribilancia from './inv-ribilancia.js';
import * as costi from './inv-costi.js';
import * as futuro from './inv-futuro.js';

const TABS = [['panoramica', 'Panoramica', panoramica], ['ribilancia', 'Ribilancia', ribilancia], ['costi', 'Costi', costi], ['futuro', 'Futuro', futuro]];
let market = null, loading = false; // prezzi live: caricati una volta, poi ridisegno

async function importFile(file) {
  try {
    const X = await import(XLSX_URL);
    const wb = X.read(await file.arrayBuffer());
    const { positions, cashCents } = I.parseBankRows(X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }));
    put('holdings', { id: today(), date: today(), positions, cashCents });
    market = null;
    toast(`Caricati ${positions.length} titoli`);
  } catch (e) { alert('File non letto: ' + e.message); }
}

route('investimenti', (el, q) => {
  const snaps = all('holdings').sort((a, b) => (a.id < b.id ? -1 : 1)), last = snaps.at(-1);
  const upload = `<label class="upload"><input type="file" accept=".xlsx,.xls" data-file hidden><span>Carica file banca</span></label>`;
  el.addEventListener('change', e => { if (e.target.matches('[data-file]') && e.target.files[0]) importFile(e.target.files[0]); });
  el.addEventListener('click', e => {
    const h = e.target.closest('[data-help]'), t = e.target.closest('[data-tab]');
    if (h) {
      const x = HELP[h.dataset.help];
      sheet(`<h1>${esc(x.title)}</h1><h2>Cos'è</h2><p>${esc(x.what)}</p><h2>Da dove vengono i dati</h2><p class="muted">${esc(x.data)}</p>`);
    } else if (t) go(`#investimenti?t=${t.dataset.tab}`);
  });
  if (!last) {
    el.innerHTML = `<h1>Investimenti</h1><div class="card"><p>Carica l'export del deposito titoli (il file Excel della banca con ISIN, quantità e prezzi).</p>${upload}</div>`;
    return;
  }
  const inst = Object.fromEntries(all('instruments').map(i => [i.id, i])), inv = invest();
  if (!market && !loading) {
    loading = true;
    loadMarket(last.positions, inst).then(m => { market = m; }).finally(() => { loading = false; refresh(); });
  }
  const livePrice = market?.price || {};
  const P = last.positions.map(p => (livePrice[p.isin] ? { ...p, valueCents: Math.round(p.qty * livePrice[p.isin] * 100) } : p))
    .sort((a, b) => b.valueCents - a.valueCents);
  const nLive = P.filter(p => livePrice[p.isin]).length;
  const tot = P.reduce((a, p) => a + p.valueCents, 0), cost = P.reduce((a, p) => a + p.costCents, 0);
  const targets = I.vehicles(inv.targets, inst).map(t => ({ ...t, isin: t.isin === '-' ? '' : t.isin }));
  const risk = market && I.portfolioSeries(P, market.weekly);
  const ctx = {
    P, last, snaps, inst, inv, tot, cost, targets, market, loading, risk, saveInvest,
    classes: I.byClass(P, inst),
    tgt: Object.fromEntries(targets.map(t => [t.cls, t.pct / 100])),
    unit: Object.fromEntries(P.map(p => [p.isin, Math.round(p.valueCents / p.qty)])), // prezzo di una quota in centesimi
    nameOf: isin => inst[isin]?.name || P.find(p => p.isin === isin)?.name || isin,
    stats: risk && I.riskStats(risk.series.map(s => s.cents)),
    resetMarket: () => { market = null; },
  };
  const [tab, , mod] = TABS.find(t => t[0] === q.get('t')) || TABS[0];

  el.innerHTML = `
    <h1>Investimenti</h1>
    <div class="card hero"><span class="label">Titoli · ${nLive ? `prezzi live (${nLive}/${P.length})` : `prezzi del file del ${dateIt(last.date)}`}${loading ? ' · aggiorno…' : ''} ${help('valore')}</span>
      <div class="big">${formatEuro(tot)}</div>
      <div class="delta ${tot >= cost ? 'in' : 'out'}">${signed(tot - cost)} (${pct1((tot - cost) / cost)}) <span class="muted">sul prezzo di carico</span></div>
      <p class="muted">Liquidità ${formatEuro(last.cashCents)} · file del ${dateIt(last.date)}</p>${upload}</div>
    <div class="seg tabs" role="tablist">${TABS.map(([k, label]) => `<button role="tab" data-tab="${k}" class="${k === tab ? 'on' : ''}" aria-selected="${k === tab}">${label}</button>`).join('')}</div>
    ${mod.html(ctx)}`;
  mod.bind(el, ctx);
});
