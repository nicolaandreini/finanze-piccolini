// Linguetta Costi: TER medio, zainetto fiscale.
import { sheet, toast, today, $ } from '../ui.js';
import { formatEuro, parseAmount } from '../money.js';
import { signed } from './common.js';
import * as I from '../invest.js';
import { title, pct2 } from './inv-common.js';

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

export function html({ P, inst, inv }) {
  const ter = I.weightedTer(P, inst), tax = I.taxBuckets(P);
  const year = Number(today().slice(0, 4));
  const losses = inv.taxLosses.filter(l => I.lossExpiry(l.year) >= year);
  return `
    ${title('Costi', 'ter')}
    <div class="kpis"><div><span class="muted">TER medio</span><b>${pct2(ter.ter)}</b></div>
      <div><span class="muted">Costo all'anno</span><b>${formatEuro(ter.annualCents)}</b></div></div>

    ${title('Zainetto fiscale', 'zainetto', '<a data-loss>+ Minus ›</a>')}
    <div class="kpis">
      <div><span class="muted">Guadagno latente ETF<br><small>tassato 26%, non compensabile</small></span><b class="${tax.etfGain >= 0 ? 'in' : 'out'}">${signed(tax.etfGain)}</b></div>
      <div><span class="muted">Perdite latenti azioni/ETC<br><small>vendendo diventano minus</small></span><b class="out">${signed(tax.diversiLoss)}</b></div>
      <div><span class="muted">Guadagni latenti azioni/ETC<br><small>compensabili con le minus</small></span><b class="in">${signed(tax.diversiGain)}</b></div>
      ${losses.map(l => `<div><span class="muted">Minus ${l.year}<br><small>scade il 31/12/${I.lossExpiry(l.year)}</small></span><b>${formatEuro(l.cents)}</b></div>`).join('')}</div>`;
}

export function bind(el, ctx) {
  el.addEventListener('click', e => { if (e.target.closest('[data-loss]')) addLoss(ctx); });
}
