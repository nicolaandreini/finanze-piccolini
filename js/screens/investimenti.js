import { route, esc, sheet, toast, chart, css, today, dateIt, pct, refresh, $, $$ } from '../ui.js';
import { all, put, config } from '../db.js';
import { formatEuro, parseAmount } from '../money.js';
import { signed } from './common.js';
import { loadMarket } from '../prices.js';
import { XLSX_URL } from '../backup.js';
import * as I from '../invest.js';

const fmtNum = c => (c ? (c / 100).toFixed(2).replace('.', ',') : '');
const euro0 = c => `${Math.round(c / 100).toLocaleString('it-IT')} €`; // senza centesimi: stime
const pct1 = x => `${(x * 100).toFixed(1).replace('.', ',')}%`;
const invest = () => ({ ...I.DEFAULT_INVEST, ...config().invest });
const saveInvest = patch => put('config', { ...config(), invest: { ...invest(), ...patch } });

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

function editTargets(inv, inst, positions) {
  const opts = cls => positions.filter(p => I.clsOf(p, inst) === cls);
  const veh = I.vehicles(inv.targets, inst);
  const s = sheet(`<h1>Obiettivo</h1><p class="muted">Percentuali del portafoglio titoli (liquidità esclusa). Totale 100.</p>
    <label>Versamento abituale €<input data-monthly inputmode="decimal" value="${fmtNum(inv.monthlyCents)}"></label>
    ${veh.map((t, k) => `<div class="card"><b>${esc(t.cls)}</b>
      <label>Percentuale<input data-pct="${k}" inputmode="numeric" value="${t.pct}"></label>
      <label>Si compra con<select data-isin="${k}"><option value="">— non si compra (tetto) —</option>
        ${opts(t.cls).map(p => `<option value="${esc(p.isin)}" ${p.isin === t.isin ? 'selected' : ''}>${esc(inst[p.isin]?.name || p.name)}</option>`).join('')}</select></label></div>`).join('')}
    <button class="primary">Salva</button>`);
  $('.primary', s.el).onclick = () => {
    const targets = inv.targets.map((t, k) => ({ ...t, pct: Number($(`[data-pct="${k}"]`, s.el).value), isin: $(`[data-isin="${k}"]`, s.el).value }));
    const sum = targets.reduce((a, t) => a + t.pct, 0), monthlyCents = parseAmount($('[data-monthly]', s.el).value);
    if (targets.some(t => !Number.isFinite(t.pct) || t.pct < 0) || sum !== 100) return toast(`Le percentuali sommano a ${sum}, devono fare 100`);
    if (!monthlyCents) return toast('Versamento non valido');
    // "non si compra" va salvato esplicitamente, altrimenti vehicles() ripesca l'ETF segnato nella scheda
    saveInvest({ targets: targets.map(t => ({ ...t, isin: t.isin || '-' })), monthlyCents });
    s.close();
  };
}

function editInstrument(p, inst) {
  const i = inst[p.isin] || {};
  const s = sheet(`<h1>${esc(i.name || p.name)}</h1>
    <div class="kpis"><div><span class="muted">ISIN</span><b>${esc(p.isin)}</b></div>
      <div><span class="muted">Quantità</span><b>${p.qty.toLocaleString('it-IT')}</b></div>
      <div><span class="muted">Prezzo medio</span><b>${p.avgPrice?.toLocaleString('it-IT') ?? '—'} ${p.ccy === 'EUR' ? '€' : esc(p.ccy)}</b></div>
      <div><span class="muted">Valore</span><b>${formatEuro(p.valueCents)}</b></div>
      <div><span class="muted">Guadagno</span><b class="${p.valueCents >= p.costCents ? 'in' : 'out'}">${signed(p.valueCents - p.costCents)}</b></div>
      <div><span class="muted">Costo annuo (TER)</span><b>${i.ter != null ? pct1(i.ter) : '—'}</b></div></div>
    <label>Classe<select name="cls">${[...I.CLASSES].map(c => `<option ${c === I.clsOf(p, inst) ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <label>Simbolo Yahoo (per i prezzi)<input name="symbol" value="${esc(i.symbol || '')}" placeholder="es. SWDA.MI"></label>
    <button class="primary">Salva</button>`);
  $('.primary', s.el).onclick = () => {
    put('instruments', { name: p.name, ...i, id: p.isin, cls: $('[name=cls]', s.el).value, symbol: $('[name=symbol]', s.el).value.trim().toUpperCase() });
    market = null;
    s.close();
  };
}

function addLoss(inv) {
  const s = sheet(`<h1>Minusvalenza realizzata</h1><p class="muted">Dal rendiconto fiscale della banca. Si può usare fino al 31/12 del quarto anno dopo.</p>
    <label>Anno<input name="year" inputmode="numeric" value="${today().slice(0, 4)}"></label>
    <label>Importo €<input name="amount" inputmode="decimal"></label><button class="primary">Aggiungi</button>`);
  $('.primary', s.el).onclick = () => {
    const year = Number($('[name=year]', s.el).value), cents = parseAmount($('[name=amount]', s.el).value);
    if (!(year > 2000) || !cents) return toast('Controlla anno e importo');
    saveInvest({ taxLosses: [...inv.taxLosses, { year, cents }] });
    s.close();
  };
}

const bars = rows => rows.map(r => `<div><div class="row between"><span>${esc(r.name)}</span><b>${pct1(r.weight)}</b></div>
  <div class="bar"><i style="width:${Math.min(100, r.weight * 100)}%"></i></div></div>`).join('');

route('investimenti', el => {
  const snaps = all('holdings').sort((a, b) => (a.id < b.id ? -1 : 1)), last = snaps.at(-1);
  const upload = `<label class="upload"><input type="file" accept=".xlsx,.xls" data-file hidden><span>Carica file banca</span></label>`;
  el.addEventListener('change', e => { if (e.target.matches('[data-file]') && e.target.files[0]) importFile(e.target.files[0]); });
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
  const classes = I.byClass(P, inst), targets = I.vehicles(inv.targets, inst).map(t => ({ ...t, isin: t.isin === '-' ? '' : t.isin }));
  const tgt = Object.fromEntries(targets.map(t => [t.cls, t.pct / 100]));
  // prezzo di una quota in centesimi: live, altrimenti dal file
  const unit = Object.fromEntries(P.map(p => [p.isin, Math.round((p.valueCents / p.qty))]));
  const nameOf = isin => inst[isin]?.name || P.find(p => p.isin === isin)?.name || isin;
  const ter = I.weightedTer(P, inst), tax = I.taxBuckets(P), dup = I.overlaps(P.map(p => ({ ...p, name: nameOf(p.isin) })), inst);
  const unknown = P.filter(p => I.clsOf(p, inst) === 'Da classificare');
  const year = Number(today().slice(0, 4));
  const losses = inv.taxLosses.filter(l => I.lossExpiry(l.year) >= year);
  const risk = market && I.portfolioSeries(P, market.weekly), stats = risk && I.riskStats(risk.series.map(s => s.cents));
  const warnings = [
    ...unknown.map(p => `${esc(p.name)}: senza scheda, tocca il titolo per scegliere la classe`),
    ...dup.map(d => `${d.names.length} ETF replicano ${esc(d.index)} (${d.names.map(esc).join(', ')}): versa solo su uno`),
    ...classes.filter(c => tgt[c.cls] != null && c.weight > tgt[c.cls] + 0.05).map(c => `${c.cls} al ${pct(c.weight)}, obiettivo ${pct(tgt[c.cls])}: i versamenti lo diluiscono`),
  ];

  el.innerHTML = `
    <h1>Investimenti</h1>
    <div class="card hero"><span class="label">Titoli · ${nLive ? `prezzi live (${nLive}/${P.length})` : `prezzi del file del ${dateIt(last.date)}`}${loading ? ' · aggiorno…' : ''}</span>
      <div class="big">${formatEuro(tot)}</div>
      <div class="delta ${tot >= cost ? 'in' : 'out'}">${signed(tot - cost)} (${pct1((tot - cost) / cost)}) <span class="muted">sul prezzo di carico</span></div>
      <p class="muted">Liquidità ${formatEuro(last.cashCents)} · file del ${dateIt(last.date)}</p>${upload}</div>

    <div class="section-title"><h2>Versamento</h2><a data-targets>Obiettivo ›</a></div>
    <div class="card"><label>Quanto investi ora €<input data-amount inputmode="decimal" value="${fmtNum(inv.monthlyCents)}"></label><div data-orders class="list"></div>
      <p class="muted" style="margin:8px 0 0">Riempie le classi più sotto obiettivo, al massimo 2 ordini, quote intere. Calcolo meccanico, non un consiglio.</p></div>

    <div class="section-title"><h2>Allocazione</h2><span class="muted">oggi / obiettivo</span></div>
    <div class="card list">${classes.filter(c => c.cents || tgt[c.cls]).map(c => `<div>
      <div class="row between"><span>${esc(c.cls)}</span><span><b>${pct(c.weight)}</b> <span class="muted">/ ${tgt[c.cls] != null ? pct(tgt[c.cls]) : '—'}</span></span></div>
      <div class="bar ${tgt[c.cls] != null && c.weight > tgt[c.cls] + 0.05 ? 'warn' : ''}"><i style="width:${Math.min(100, c.weight * 100)}%"></i></div></div>`).join('')}</div>

    ${warnings.length ? `<div class="section-title"><h2>Da sapere</h2></div><div class="card list">${warnings.map(w => `<div class="muted">${w}</div>`).join('')}</div>` : ''}

    <div class="section-title"><h2>Rischio</h2><span class="muted">portafoglio di oggi, 5 anni</span></div>
    <div class="card">${stats ? `<div class="hero-split" style="border:0;margin:0;padding:0">
        <div><span class="label muted">Volatilità annua</span><b>${pct1(stats.vol)}</b></div>
        <div><span class="label muted">Calo peggiore</span><b class="out">${pct1(stats.maxDd)}</b></div></div>
      <div class="chart-box" style="height:160px"><canvas data-risk></canvas></div>
      <p class="muted" style="margin:6px 0 0">Come sarebbe andato il portafoglio di oggi negli ultimi anni.${risk.missing ? ` ${risk.missing} titoli senza storico (contati fermi).` : ''}
        In un anno brutto (circa 1 su 20) può perdere intorno a ${euro0(Math.round(tot * stats.vol * 1.65 / 100000) * 100000)}: con 8-15 anni davanti si aspetta.</p>`
      : `<p class="muted">${loading ? 'Scarico lo storico dei prezzi…' : 'Storico non disponibile (serve la rete e le schede dei titoli).'}</p>`}</div>

    <div class="section-title"><h2>Aree geografiche</h2><span class="muted">dentro gli ETF</span></div>
    <div class="card list">${bars(I.lookThrough(P, inst, 'regions').slice(0, 8))}</div>
    <div class="section-title"><h2>Settori</h2><span class="muted">dentro gli ETF</span></div>
    <div class="card list">${bars(I.lookThrough(P, inst, 'sectors').slice(0, 8))}</div>

    <div class="section-title"><h2>Costi</h2></div>
    <div class="kpis"><div><span class="muted">TER medio</span><b>${(ter.ter * 100).toFixed(2).replace('.', ',')}%</b></div>
      <div><span class="muted">Costo all'anno</span><b>${formatEuro(ter.annualCents)}</b></div></div>

    <div class="section-title"><h2>Zainetto fiscale</h2><a data-loss>+ Minus ›</a></div>
    <div class="kpis">
      <div><span class="muted">Guadagno latente ETF<br><small>tassato 26%, non compensabile</small></span><b class="${tax.etfGain >= 0 ? 'in' : 'out'}">${signed(tax.etfGain)}</b></div>
      <div><span class="muted">Perdite latenti azioni/ETC<br><small>vendendo diventano minus</small></span><b class="out">${signed(tax.diversiLoss)}</b></div>
      <div><span class="muted">Guadagni latenti azioni/ETC<br><small>compensabili con le minus</small></span><b class="in">${signed(tax.diversiGain)}</b></div>
      ${losses.map(l => `<div><span class="muted">Minus ${l.year}<br><small>scade il 31/12/${I.lossExpiry(l.year)}</small></span><b>${formatEuro(l.cents)}</b></div>`).join('')}</div>

    <div class="section-title"><h2>Proiezione</h2><span class="muted">${formatEuro(inv.monthlyCents)} al mese</span></div>
    <div class="card"><table><tr><th>Rendimento annuo</th><th>10 anni</th><th>15 anni</th></tr>
      ${[0.03, 0.05, 0.07].map(r => `<tr><td>${pct(r)}</td><td>${euro0(I.projection(tot, inv.monthlyCents, 10, r))}</td><td>${euro0(I.projection(tot, inv.monthlyCents, 15, r))}</td></tr>`).join('')}</table>
      <p class="muted" style="margin:6px 0 0">Versato in tutto: ${euro0(cost + inv.monthlyCents * 120)} a 10 anni. Prima delle tasse, senza inflazione.</p></div>

    <div class="section-title"><h2>Posizioni</h2><span class="muted">${P.length} titoli</span></div>
    <div class="card list">${P.map(p => `<a class="item" data-isin="${esc(p.isin)}"><span class="grow"><div class="ellipsis">${esc(nameOf(p.isin))}</div>
      <div class="muted">${esc(I.clsOf(p, inst))} · ${pct1(p.valueCents / tot)}</div></span>
      <span style="text-align:right"><b>${formatEuro(p.valueCents)}</b><div class="muted ${p.valueCents >= p.costCents ? 'in' : 'out'}">${pct1((p.valueCents - p.costCents) / p.costCents)}</div></span></a>`).join('')}</div>

    ${snaps.length > 1 ? `<div class="section-title"><h2>Storico dei caricamenti</h2></div>
    <div class="card"><table><tr><th>Data</th><th>Valore</th><th>Carico</th></tr>${[...snaps].reverse().map(s => `<tr><td>${dateIt(s.date)}</td>
      <td>${formatEuro(s.positions.reduce((a, p) => a + p.valueCents, 0))}</td><td>${formatEuro(s.positions.reduce((a, p) => a + p.costCents, 0))}</td></tr>`).join('')}</table></div>` : ''}`;

  const showOrders = () => {
    const amount = parseAmount($('[data-amount]', el).value);
    const box = $('[data-orders]', el);
    if (!amount) { box.innerHTML = '<p class="muted">Scrivi un importo.</p>'; return; }
    const s = I.suggest(amount, P, inst, targets, unit);
    box.innerHTML = s.orders.length ? s.orders.map(o => `<div class="row between"><span class="grow"><b>${esc(nameOf(o.isin))}</b>
        <div class="muted">${esc(o.cls)} · ${o.qty} quote × ${formatEuro(unit[o.isin])}</div></span><b>${formatEuro(o.cents)}</b></div>`).join('')
      + `<div class="muted">Resto: ${formatEuro(s.restCents)} (prezzi indicativi, commissioni escluse)</div>`
      : '<p class="muted">Nessun ETF da comprare: indica nell\'obiettivo con cosa comprare ogni classe.</p>';
  };
  showOrders();
  $('[data-amount]', el).addEventListener('input', showOrders);

  if (stats) chart($('[data-risk]', el), {
    type: 'line',
    data: { labels: risk.series.map(s => dateIt(new Date((s.week * 604800 - 3 * 86400) * 1000).toISOString().slice(0, 10))),
      datasets: [{ label: 'Valore', data: risk.series.map(s => s.cents / 100), borderColor: css('--primary'), tension: 0 }] },
    options: { plugins: { legend: { display: false } }, interaction: { mode: 'index', intersect: false }, scales: { x: { display: false }, y: { display: false } } },
  });

  el.addEventListener('click', e => {
    const t = e.target.closest('[data-isin], [data-targets], [data-loss]');
    if (!t) return;
    if (t.dataset.isin) editInstrument(P.find(p => p.isin === t.dataset.isin), inst);
    else if ('targets' in t.dataset) editTargets(inv, inst, P);
    else addLoss(inv);
  });
});
