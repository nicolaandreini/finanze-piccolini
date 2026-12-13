// Linguetta Costi: TER medio, alternative più economiche, conviene cambiare, TER futuro, costo cumulato, zainetto.
import { esc, sheet, toast, today, $ } from '../ui.js';
import { formatEuro, parseAmount } from '../money.js';
import { signed } from './common.js';
import * as I from '../invest.js';
import { title, help, showHelp, pct1, pct2, euro0 } from './inv-common.js';

const RATE = 0.06; // rendimento lordo di riferimento per costo cumulato e "conviene cambiare"

function addLoss(ctx) {
  const s = sheet(`<h1>Minusvalenza realizzata</h1><p class="muted">Dal rendiconto fiscale della banca. Si può usare fino al 31/12 del quarto anno dopo.</p>
    <label>Anno<input name="year" inputmode="numeric" value="${today().slice(0, 4)}"></label>
    <label>Importo €<input name="amount" inputmode="decimal"></label><button class="primary">Aggiungi</button>`);
  $('.primary', s.el).onclick = () => {
    const year = Number($('[name=year]', s.el).value), cents = parseAmount($('[name=amount]', s.el).value);
    if (!(year > 2000) || !cents) return toast('Controlla anno e importo');
    ctx.saveInvest({ taxLosses: [...ctx.inv.taxLosses, { year, cents }] });
    s.close();
  };
}

// Foglio "Conviene cambiare?" per una posizione con alternativa.
function switchSheet(p, ctx) {
  const i = ctx.inst[p.isin], alt = i.alt;
  const s = sheet(`<h1>Conviene cambiare? ${help('cambiare')}</h1>
    <p><b>${esc(i.name)}</b> (${pct2(i.ter)}) → <b>${esc(alt.name)}</b> (${pct2(alt.ter)})</p>
    ${alt.note ? `<p class="muted">${esc(alt.note)}</p>` : ''}
    <label>Anni da confrontare: <b data-yv></b><input type="range" data-y min="1" max="30" value="10"></label>
    <label>Rendimento lordo annuo: <b data-rv></b><input type="range" data-r min="0" max="12" step="0.5" value="${RATE * 100}"></label>
    <div class="kpis" data-out></div>
    ${p.kind !== 'etf' ? '<p class="muted">È un ETC/azione: le minusvalenze nello zainetto possono ridurre o azzerare la tassa di oggi.</p>' : ''}`);
  const draw = () => {
    const years = Number($('[data-y]', s.el).value), rate = Number($('[data-r]', s.el).value) / 100;
    $('[data-yv]', s.el).textContent = `${years}`;
    $('[data-rv]', s.el).textContent = pct1(rate);
    const r = I.switchCompare({ valueCents: p.valueCents, costCents: p.costCents, ter: i.ter, altTer: alt.ter, feeCents: ctx.inv.feeCents, rate, years });
    $('[data-out]', s.el).innerHTML = `
      <div><span class="muted">Tasse da pagare oggi vendendo</span><b>${formatEuro(r.taxNowCents)}</b></div>
      <div><span class="muted">Commissioni (vendita + acquisto)</span><b>${formatEuro(2 * ctx.inv.feeCents)}</b></div>
      <div><span class="muted">Tenendo, tra ${years} anni (netto)</span><b>${euro0(r.keepCents)}</b></div>
      <div><span class="muted">Cambiando, tra ${years} anni (netto)</span><b>${euro0(r.switchCents)}</b></div>
      <div><span class="muted">Differenza</span><b class="${r.diffCents >= 0 ? 'in' : 'out'}">${signed(r.diffCents)}</b></div>
      <div><span class="muted">Il cambio si ripaga</span><b>${r.breakEven ? `dopo ${r.breakEven} ${r.breakEven === 1 ? 'anno' : 'anni'}` : 'non entro 30 anni'}</b></div>`;
  };
  s.el.addEventListener('input', draw);
  s.el.addEventListener('click', showHelp);
  draw();
}

export function html({ P, inst, inv, tot, targets }) {
  const ter = I.weightedTer(P, inst), tax = I.taxBuckets(P);
  const year = Number(today().slice(0, 4));
  const losses = inv.taxLosses.filter(l => I.lossExpiry(l.year) >= year);
  const alts = P.filter(p => inst[p.isin]?.alt && inst[p.isin].ter != null && inst[p.isin].alt.ter < inst[p.isin].ter)
    .map(p => ({ p, i: inst[p.isin], save: Math.round(p.valueCents * (inst[p.isin].ter - inst[p.isin].alt.ter)) }))
    .sort((a, b) => b.save - a.save);
  const fut = I.futureTer(P, inst, targets, inv.monthlyCents, 15);
  const cum = n => I.projection(tot, inv.monthlyCents, n, RATE) - I.projection(tot, inv.monthlyCents, n, RATE - ter.ter);
  return `
    ${title('Costi', 'ter')}
    <div class="kpis"><div><span class="muted">TER medio</span><b>${pct2(ter.ter)}</b></div>
      <div><span class="muted">Costo all'anno</span><b>${formatEuro(ter.annualCents)}</b></div></div>

    ${title('Alternative più economiche', 'alternative')}
    <div class="card list">${alts.length ? alts.map(({ p, i, save }) => `<a class="item" data-switch="${esc(p.isin)}"><span class="grow">
        <div class="ellipsis">${esc(i.name)} <span class="muted">${pct2(i.ter)}</span></div>
        <div class="muted ellipsis">→ ${esc(i.alt.name)} ${pct2(i.alt.ter)}${i.alt.note ? ` · ${esc(i.alt.note)}` : ''}</div></span>
        <span style="text-align:right"><b class="in">−${formatEuro(save)}</b><div class="muted">all'anno ›</div></span></a>`).join('')
      + '<p class="muted" style="margin:0">Tocca una riga per vedere se conviene vendere e cambiare. Il modo senza tasse: versare d\'ora in poi sull\'alternativa.</p>'
      : '<p class="muted" style="margin:0">Nessuna alternativa più economica nelle schede dei titoli.</p>'}</div>

    ${title('TER futuro', 'ter-futuro', '<span class="muted">versando solo sull\'Obiettivo</span>')}
    <div class="card"><table><tr><th>Tra</th>${[0, 1, 3, 5, 10, 15].map(y => `<th>${y ? `${y} a` : 'oggi'}</th>`).join('')}</tr>
      <tr><td>TER</td>${[0, 1, 3, 5, 10, 15].map(y => `<td>${pct2(fut[y].ter)}</td>`).join('')}</tr></table></div>

    ${title('Costo cumulato', 'costo-cumulato')}
    <div class="kpis"><div><span class="muted">In 10 anni</span><b>${euro0(cum(10))}</b></div>
      <div><span class="muted">In 15 anni</span><b>${euro0(cum(15))}</b></div></div>

    ${title('Zainetto fiscale', 'zainetto', '<a data-loss>+ Minus ›</a>')}
    <div class="kpis">
      <div><span class="muted">Guadagno latente ETF<br><small>tassato 26%, non compensabile</small></span><b class="${tax.etfGain >= 0 ? 'in' : 'out'}">${signed(tax.etfGain)}</b></div>
      <div><span class="muted">Perdite latenti azioni/ETC<br><small>vendendo diventano minus</small></span><b class="out">${signed(tax.diversiLoss)}</b></div>
      <div><span class="muted">Guadagni latenti azioni/ETC<br><small>compensabili con le minus</small></span><b class="in">${signed(tax.diversiGain)}</b></div>
      ${losses.map(l => `<div><span class="muted">Minus ${l.year}<br><small>scade il 31/12/${I.lossExpiry(l.year)}</small></span><b>${formatEuro(l.cents)}</b></div>`).join('')}</div>`;
}

export function bind(el, ctx) {
  el.addEventListener('click', e => {
    const sw = e.target.closest('[data-switch]');
    if (sw) switchSheet(ctx.P.find(p => p.isin === sw.dataset.switch), ctx);
    else if (e.target.closest('[data-loss]')) addLoss(ctx);
  });
}
