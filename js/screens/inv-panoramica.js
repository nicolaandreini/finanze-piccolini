// Linguetta Panoramica: riga della diagnosi, confronto con MSCI World, andamento reale, rischio, posizioni, storico.
import { esc, sheet, chart, css, dateIt, $, $$ } from '../ui.js';
import { put } from '../db.js';
import { formatEuro } from '../money.js';
import { signed } from './common.js';
import * as I from '../invest.js';
import { title, pct1, euro0 } from './inv-common.js';
import { diagnosis } from './inv-esposizione.js';

function editInstrument(p, ctx) {
  const i = ctx.inst[p.isin] || {};
  const s = sheet(`<h1>${esc(i.name || p.name)}</h1>
    <div class="kpis"><div><span class="muted">ISIN</span><b>${esc(p.isin)}</b></div>
      <div><span class="muted">Quantità</span><b>${p.qty.toLocaleString('it-IT')}</b></div>
      <div><span class="muted">Prezzo medio</span><b>${p.avgPrice?.toLocaleString('it-IT') ?? '—'} ${p.ccy === 'EUR' ? '€' : esc(p.ccy)}</b></div>
      <div><span class="muted">Valore</span><b>${formatEuro(p.valueCents)}</b></div>
      <div><span class="muted">Guadagno</span><b class="${p.valueCents >= p.costCents ? 'in' : 'out'}">${signed(p.valueCents - p.costCents)}</b></div>
      <div><span class="muted">Costo annuo (TER)</span><b>${i.ter != null ? pct1(i.ter) : '—'}</b></div>
      <div><span class="muted">Acquisto stimato</span><b>${ctx.buy[p.isin] != null ? weekLabel(ctx.buy[p.isin]) : '—'}</b></div></div>
    <label>Classe<select name="cls">${[...I.CLASSES].map(c => `<option ${c === I.clsOf(p, ctx.inst) ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <label>Simbolo Yahoo (per i prezzi)<input name="symbol" value="${esc(i.symbol || '')}" placeholder="es. SWDA.MI"></label>
    <button class="primary">Salva</button>`);
  $('.primary', s.el).onclick = () => {
    put('instruments', { name: p.name, ...i, id: p.isin, cls: $('[name=cls]', s.el).value, symbol: $('[name=symbol]', s.el).value.trim().toUpperCase() });
    ctx.resetMarket();
    s.close();
  };
}

let years = 5; // periodo del confronto

// Portafoglio ricostruito dai prezzi di carico (vedi I.buyWeek), settimanale e giornaliero, e gli stessi versamenti in MSCI World.
const toDay = buy => Object.fromEntries(Object.entries(buy).map(([i, w]) => [i, I.dayKey(w * 604800 - 3 * 86400)])); // lunedì della settimana
function history({ P, market, buy }) {
  if (!market?.bench.size) return null;
  const s = I.realSeries(P, market.weekly, buy);
  return s.length > 1 && { s, bench: I.sameFlows(s, market.bench), out: P.length - P.filter(p => buy[p.isin] != null).length };
}

// Variazioni su periodi a ritroso dall'ultimo giorno di borsa: le tue senza contare i versamenti, MSCI World com'è.
function changes({ P, market, buy }) {
  if (!market?.benchDaily?.size) return null;
  const mine = I.realSeries(P, market.daily, toDay(buy)), bench = I.indexSeries(market.benchDaily);
  const last = Math.max(mine.at(-1)?.week ?? 0, bench.at(-1).week);
  const d = new Date(last * 86400000), back = (y, m, dd) => I.dayKey(Date.UTC(d.getUTCFullYear() + y, d.getUTCMonth() + m, d.getUTCDate() + dd) / 1000);
  const periods = [['1 giorno', last - 1], ['1 settimana', last - 7], ['1 mese', back(0, -1, 0)], ['3 mesi', back(0, -3, 0)],
    ['Da inizio anno', I.dayKey(Date.UTC(d.getUTCFullYear(), 0, 0) / 1000)], ['1 anno', back(-1, 0, 0)]];
  return periods.map(([label, since]) => ({ label, mine: I.realChange(mine, since), bench: I.realChange(bench, since) }));
}
const pctS = x => (x == null ? '—' : `<span class="${x >= 0 ? 'in' : 'out'}">${x > 0 ? '+' : x < 0 ? '−' : ''}${pct1(Math.abs(x))}</span>`);
const changesBody = ctx => {
  const rows = changes(ctx);
  return rows ? `<table style="white-space:nowrap"><tr><th></th><th>Tuo</th><th></th><th>MSCI World</th></tr>${rows.map(r => `<tr><td>${r.label}</td>
    <td>${pctS(r.mine?.pct)}</td><td class="muted">${r.mine ? `${r.mine.cents > 0 ? '+' : r.mine.cents < 0 ? '−' : ''}${euro0(Math.abs(r.mine.cents))}` : ''}</td><td>${pctS(r.bench?.pct)}</td></tr>`).join('')}</table>`
    : `<p class="muted">${ctx.loading ? 'Scarico i prezzi…' : 'Serve la rete per scaricare i prezzi.'}</p>`;
};

// Confronto: portafoglio di oggi e MSCI World, base 100, sulle settimane in comune degli ultimi `years` anni.
function compare({ risk, market }) {
  if (!risk?.series.length || !market?.bench.size) return null;
  const a = I.alignSeries(risk.series, market.bench), n = years * 52 + 1;
  const mine = I.periodStats(a.mine, n), bench = I.periodStats(a.bench, n);
  return mine && bench && { mine, bench };
}
const compareBody = (ctx, c = compare(ctx)) => (c ? `
  <div class="chart-box" style="height:170px"><canvas data-compare></canvas></div>
  <table><tr><th></th><th>Tuo</th><th>MSCI World</th></tr>
    <tr><td>Rendimento annuo</td><td>${pct1(c.mine.cagr)}</td><td>${pct1(c.bench.cagr)}</td></tr>
    <tr><td>Volatilità</td><td>${pct1(c.mine.vol)}</td><td>${pct1(c.bench.vol)}</td></tr>
    <tr><td>Calo peggiore</td><td class="out">${pct1(c.mine.maxDd)}</td><td class="out">${pct1(c.bench.maxDd)}</td></tr></table>
  <p class="muted" style="margin:6px 0 0">Il portafoglio di oggi con i pesi di oggi, non il tuo rendimento reale. Entrambi partono da 100.</p>`
  : `<p class="muted">${ctx.loading ? 'Scarico i prezzi…' : 'Serve la rete per scaricare i prezzi storici.'}</p>`);
const historyBody = (ctx, h = history(ctx)) => {
  if (!h) return `<p class="muted">${ctx.loading ? 'Scarico i prezzi…' : 'Serve la rete per scaricare i prezzi storici.'}</p>`;
  const l = h.s.at(-1), b = h.bench.at(-1).cents;
  return `<div class="chart-box" style="height:170px"><canvas data-real></canvas></div>
    <table><tr><th></th><th>Valore</th><th>Guadagno</th></tr>
      <tr><td>Tuo</td><td>${euro0(l.cents)}</td><td>${signedPct(l.cents, l.invested)}</td></tr>
      <tr><td>Stessi soldi in MSCI World</td><td>${euro0(b)}</td><td>${signedPct(b, l.invested)}</td></tr>
      <tr><td>Versato</td><td>${euro0(l.invested)}</td><td></td></tr></table>
    <p class="muted" style="margin:6px 0 0">Stima: ogni titolo comprato tutto insieme nella settimana in cui costava quanto il tuo prezzo di carico (la vedi toccando il titolo).
      Se l'hai comprato in più volte la data è una media.${h.out ? ` ${h.out} ${h.out === 1 ? 'titolo' : 'titoli'} senza storico esclusi.` : ''} I titoli venduti non ci sono.</p>`;
};
const signedPct = (v, inv) => `<span class="${v >= inv ? 'in' : 'out'}">${v >= inv ? '+' : '−'}${euro0(Math.abs(v - inv))} (${pct1(Math.abs(v / inv - 1))})</span>`;
function drawHistory(el, ctx) {
  const h = history(ctx), cv = $('[data-real]', el);
  if (!h || !cv) return;
  chart(cv, {
    type: 'line',
    data: { labels: h.s.map(x => weekLabel(x.week)), datasets: [
      { label: 'Tuo', data: h.s.map(x => x.cents / 100), borderColor: css('--primary'), tension: 0 },
      { label: 'MSCI World', data: h.bench.map(x => x.cents / 100), borderColor: css('--muted'), borderDash: [4, 3], tension: 0 },
      { label: 'Versato', data: h.s.map(x => x.invested / 100), borderColor: '#aab6c6', stepped: true }] },
    options: { plugins: { legend: { display: true, labels: { boxWidth: 12 } }, tooltip: { callbacks: { label: x => ` ${x.dataset.label}: ${euro0(x.parsed.y * 100)}` } } },
      interaction: { mode: 'index', intersect: false }, scales: { x: { display: false } } },
  });
}
function drawCompare(el, ctx) {
  const c = compare(ctx), cv = $('[data-compare]', el);
  if (!c || !cv) return;
  chart(cv, {
    type: 'line',
    data: { labels: c.mine.base.map(x => weekLabel(x.week)), datasets: [
      { label: 'Tuo', data: c.mine.base.map(x => x.v), borderColor: css('--primary'), tension: 0 },
      { label: 'MSCI World', data: c.bench.base.map(x => x.v), borderColor: css('--muted'), borderDash: [4, 3], tension: 0 }] },
    options: { plugins: { legend: { display: true, labels: { boxWidth: 12 } }, tooltip: { callbacks: { label: x => ` ${x.dataset.label}: ${Math.round(x.parsed.y)}` } } },
      interaction: { mode: 'index', intersect: false }, scales: { x: { display: false } } },
  });
}

export function html(ctx) {
  const { P, inst, tot, snaps, risk, stats, loading, nameOf } = ctx;
  const checks = diagnosis(ctx), warn = checks?.filter(c => c.level !== 'ok').length;
  return `
    <a class="card item" href="#investimenti?t=esposizione"><span class="dot ${warn !== 0 ? 'warn' : 'ok'}" aria-hidden="true"></span>
      <span class="grow">Diagnosi: ${!checks ? 'servono le schede nuove' : warn ? `${warn} ${warn === 1 ? 'avviso' : 'avvisi'}` : 'portafoglio omogeneo'}</span><span class="muted">Esposizione →</span></a>
    ${title('Variazioni', 'variazioni', '<span class="muted">stima dai prezzi di carico</span>')}
    <div class="card">${changesBody(ctx)}</div>

    ${title('Dal primo acquisto', 'storia', '<span class="muted">stima</span>')}
    <div class="card">${historyBody(ctx)}</div>

    ${title('Confronto con MSCI World', 'confronto')}
    <div class="card"><div class="pills" style="margin:0 0 6px">${[1, 3, 5].map(y => `<button data-years="${y}" class="${y === years ? 'on' : ''}">${y} ${y === 1 ? 'anno' : 'anni'}</button>`).join('')}</div>
      <div data-compare-box>${compareBody(ctx)}</div></div>

    ${title('Andamento reale', 'andamento', '<span class="muted">dai file della banca</span>')}
    <div class="card">${snaps.length > 1 ? '<div class="chart-box" style="height:160px"><canvas data-history></canvas></div>'
      : '<p class="muted">Servono almeno due caricamenti del file banca: carica il prossimo export tra qualche settimana.</p>'}</div>

    ${title('Rischio', 'rischio', '<span class="muted">portafoglio di oggi, 5 anni</span>')}
    <div class="card">${stats ? `<div class="hero-split" style="border:0;margin:0;padding:0">
        <div><span class="label muted">Volatilità annua</span><b>${pct1(stats.vol)}</b></div>
        <div><span class="label muted">Calo peggiore</span><b class="out">${pct1(stats.maxDd)}</b></div></div>
      <div class="chart-box" style="height:160px"><canvas data-risk></canvas></div>
      <p class="muted" style="margin:6px 0 0">Come sarebbe andato il portafoglio di oggi negli ultimi anni.${risk.missing ? ` ${risk.missing} titoli senza storico (contati fermi).` : ''}
        In un anno brutto (circa 1 su 20) può perdere intorno a ${euro0(Math.round(tot * stats.vol * 1.65 / 100000) * 100000)}: con 8-15 anni davanti si aspetta.</p>`
      : `<p class="muted">${loading ? 'Scarico lo storico dei prezzi…' : 'Storico non disponibile (serve la rete e le schede dei titoli).'}</p>`}</div>

    ${title('Posizioni', 'posizioni', `<span class="muted">${P.length} titoli</span>`)}
    <div class="card list">${P.map(p => `<a class="item" data-isin="${esc(p.isin)}"><span class="grow"><div class="ellipsis">${esc(nameOf(p.isin))}</div>
      <div class="muted">${esc(I.clsOf(p, inst))} · ${pct1(p.valueCents / tot)}</div></span>
      <span style="text-align:right"><b>${formatEuro(p.valueCents)}</b><div class="muted ${p.valueCents >= p.costCents ? 'in' : 'out'}">${pct1((p.valueCents - p.costCents) / p.costCents)}</div></span></a>`).join('')}</div>

    ${snaps.length > 1 ? `${title('Storico dei caricamenti', 'storico')}
    <div class="card"><table><tr><th>Data</th><th>Valore</th><th>Carico</th></tr>${[...snaps].reverse().map(s => `<tr><td>${dateIt(s.date)}</td>
      <td>${formatEuro(s.positions.reduce((a, p) => a + p.valueCents, 0))}</td><td>${formatEuro(s.positions.reduce((a, p) => a + p.costCents, 0))}</td></tr>`).join('')}</table></div>` : ''}`;
}

export function bind(el, ctx) {
  const { risk, stats, P, snaps } = ctx;
  drawCompare(el, ctx);
  drawHistory(el, ctx);
  if (snaps.length > 1) chart($('[data-history]', el), {
    type: 'line',
    data: { labels: snaps.map(s => dateIt(s.date)), datasets: [
      { label: 'Valore', data: snaps.map(s => s.positions.reduce((a, p) => a + p.valueCents, 0) / 100), borderColor: css('--primary'), tension: 0 },
      { label: 'Carico', data: snaps.map(s => s.positions.reduce((a, p) => a + p.costCents, 0) / 100), borderColor: css('--muted'), borderDash: [4, 3], tension: 0 }] },
    options: { plugins: { legend: { display: true, labels: { boxWidth: 12 } } }, interaction: { mode: 'index', intersect: false } },
  });
  if (stats) chart($('[data-risk]', el), {
    type: 'line',
    data: { labels: risk.series.map(s => weekLabel(s.week)),
      datasets: [{ label: 'Valore', data: risk.series.map(s => s.cents / 100), borderColor: css('--primary'), tension: 0 }] },
    options: { plugins: { legend: { display: false } }, interaction: { mode: 'index', intersect: false }, scales: { x: { display: false }, y: { display: false } } },
  });
  el.addEventListener('click', e => {
    const y = e.target.closest('[data-years]');
    if (y) {
      years = Number(y.dataset.years);
      for (const b of $$('[data-years]', el)) b.classList.toggle('on', b === y);
      globalThis.Chart?.getChart($('[data-compare]', el))?.destroy(); // il canvas sta per sparire
      $('[data-compare-box]', el).innerHTML = compareBody(ctx);
      drawCompare(el, ctx);
      return;
    }
    const t = e.target.closest('[data-isin]');
    if (t) editInstrument(P.find(p => p.isin === t.dataset.isin), ctx);
  });
}

export const weekLabel = week => dateIt(new Date((week * 604800 - 3 * 86400) * 1000).toISOString().slice(0, 10));
