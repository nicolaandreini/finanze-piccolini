// Linguetta Panoramica: rischio, aree, settori, posizioni, storico dei caricamenti.
import { esc, sheet, chart, css, dateIt, $ } from '../ui.js';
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

export function html({ P, inst, tot, snaps, risk, stats, loading, nameOf }) {
  return `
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
  const { risk, stats, P } = ctx;
  if (stats) chart($('[data-risk]', el), {
    type: 'line',
    data: { labels: risk.series.map(s => weekLabel(s.week)),
      datasets: [{ label: 'Valore', data: risk.series.map(s => s.cents / 100), borderColor: css('--primary'), tension: 0 }] },
    options: { plugins: { legend: { display: false } }, interaction: { mode: 'index', intersect: false }, scales: { x: { display: false }, y: { display: false } } },
  });
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-isin]');
    if (t) editInstrument(P.find(p => p.isin === t.dataset.isin), ctx);
  });
}

export const weekLabel = week => dateIt(new Date((week * 604800 - 3 * 86400) * 1000).toISOString().slice(0, 10));
