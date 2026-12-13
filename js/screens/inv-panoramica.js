// Linguetta Panoramica: confronto con MSCI World, andamento reale, valute, rischio, aree, settori, posizioni, storico.
import { esc, sheet, chart, css, dateIt, $, $$ } from '../ui.js';
import { put } from '../db.js';
import { formatEuro } from '../money.js';
import { signed } from './common.js';
import * as I from '../invest.js';
import { title, bars, pct1, euro0 } from './inv-common.js';

function editInstrument(p, ctx) {
  const i = ctx.inst[p.isin] || {};
  const s = sheet(`<h1>${esc(i.name || p.name)}</h1>
    <div class="kpis"><div><span class="muted">ISIN</span><b>${esc(p.isin)}</b></div>
      <div><span class="muted">Quantità</span><b>${p.qty.toLocaleString('it-IT')}</b></div>
      <div><span class="muted">Prezzo medio</span><b>${p.avgPrice?.toLocaleString('it-IT') ?? '—'} ${p.ccy === 'EUR' ? '€' : esc(p.ccy)}</b></div>
      <div><span class="muted">Valore</span><b>${formatEuro(p.valueCents)}</b></div>
      <div><span class="muted">Guadagno</span><b class="${p.valueCents >= p.costCents ? 'in' : 'out'}">${signed(p.valueCents - p.costCents)}</b></div>
      <div><span class="muted">Costo annuo (TER)</span><b>${i.ter != null ? pct1(i.ter) : '—'}</b></div></div>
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
  return `
    ${title('Confronto con MSCI World', 'confronto')}
    <div class="card"><div class="pills" style="margin:0 0 6px">${[1, 3, 5].map(y => `<button data-years="${y}" class="${y === years ? 'on' : ''}">${y} ${y === 1 ? 'anno' : 'anni'}</button>`).join('')}</div>
      <div data-compare-box>${compareBody(ctx)}</div></div>

    ${title('Andamento reale', 'andamento', '<span class="muted">dai file della banca</span>')}
    <div class="card">${snaps.length > 1 ? '<div class="chart-box" style="height:160px"><canvas data-history></canvas></div>'
      : '<p class="muted">Servono almeno due caricamenti del file banca: carica il prossimo export tra qualche settimana.</p>'}</div>

    ${title('Valute', 'valute', '<span class="muted">stima</span>')}
    <div class="card list">${bars(I.currencyExposure(P, inst))}</div>

    ${title('Rischio', 'rischio', '<span class="muted">portafoglio di oggi, 5 anni</span>')}
    <div class="card">${stats ? `<div class="hero-split" style="border:0;margin:0;padding:0">
        <div><span class="label muted">Volatilità annua</span><b>${pct1(stats.vol)}</b></div>
        <div><span class="label muted">Calo peggiore</span><b class="out">${pct1(stats.maxDd)}</b></div></div>
      <div class="chart-box" style="height:160px"><canvas data-risk></canvas></div>
      <p class="muted" style="margin:6px 0 0">Come sarebbe andato il portafoglio di oggi negli ultimi anni.${risk.missing ? ` ${risk.missing} titoli senza storico (contati fermi).` : ''}
        In un anno brutto (circa 1 su 20) può perdere intorno a ${euro0(Math.round(tot * stats.vol * 1.65 / 100000) * 100000)}: con 8-15 anni davanti si aspetta.</p>`
      : `<p class="muted">${loading ? 'Scarico lo storico dei prezzi…' : 'Storico non disponibile (serve la rete e le schede dei titoli).'}</p>`}</div>

    ${title('Aree geografiche', 'aree', '<span class="muted">dentro gli ETF</span>')}
    <div class="card list">${bars(I.lookThrough(P, inst, 'regions').slice(0, 8))}</div>
    ${title('Settori', 'settori', '<span class="muted">dentro gli ETF</span>')}
    <div class="card list">${bars(I.lookThrough(P, inst, 'sectors').slice(0, 8))}</div>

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
