import { route, esc, $ } from '../ui.js';
import { all, config } from '../db.js';
import { search, totals } from '../stats.js';
import { parseAmount, formatEuro } from '../money.js';
import { groupByDay } from './common.js';

const filt = { text: '', cat: '', from: '', to: '', min: '', max: '' };
const LIMIT = 300;

route('list', el => {
  const cats = config().categories;
  el.innerHTML = `
    <h1>Movimenti</h1>
    <div class="card">
      <input name="text" type="search" placeholder="🔍 Cerca (es. sushi, benzina…)" value="${esc(filt.text)}">
      <details style="margin-top:8px" ${filt.cat || filt.from || filt.to || filt.min || filt.max ? 'open' : ''}><summary class="muted">Filtri</summary>
        <label style="margin-top:8px">Categoria<select name="cat"><option value="">Tutte</option>${cats.map(c => `<option ${c.name === filt.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <div class="row"><label class="grow">Dal<input name="from" type="date" value="${filt.from}"></label><label class="grow">Al<input name="to" type="date" value="${filt.to}"></label></div>
        <div class="row"><label class="grow">Importo min €<input name="min" inputmode="decimal" value="${esc(filt.min)}"></label><label class="grow">max €<input name="max" inputmode="decimal" value="${esc(filt.max)}"></label></div>
        <button data-reset>Azzera filtri</button>
      </details>
    </div>
    <div data-out></div>`;

  function show() {
    const r = search(all('tx'), { ...filt, min: parseAmount(filt.min) ?? undefined, max: parseAmount(filt.max) ?? undefined });
    const t = totals(r);
    $('[data-out]', el).innerHTML = `
      <div class="card row between wrap"><span><b>${r.length}</b> movimenti</span>
        <span class="muted">uscite <b class="out">${formatEuro(t.out)}</b> · entrate <b class="in">${formatEuro(t.in)}</b></span></div>
      <div class="card list">${groupByDay(r.slice(0, LIMIT)) || '<p class="muted">Nessun movimento.</p>'}</div>
      ${r.length > LIMIT ? `<p class="muted">Mostrati i primi ${LIMIT}: usa i filtri per restringere.</p>` : ''}`;
  }
  el.addEventListener('input', e => { if (e.target.name in filt) { filt[e.target.name] = e.target.value; show(); } });
  el.addEventListener('click', e => {
    if (e.target.matches('[data-reset]')) { Object.keys(filt).forEach(k => (filt[k] = '')); location.hash = '#list?' + Date.now(); }
  });
  show();
});
