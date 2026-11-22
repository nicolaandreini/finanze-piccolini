import { route, esc, thisMonth, monthName, pct, $ } from '../ui.js';
import { all, config } from '../db.js';
import { monthSummary, addMonths } from '../stats.js';
import { formatEuro } from '../money.js';
import { icon, txItem } from './common.js';

let month = addMonths(thisMonth(), -1);

route('riepilogo', el => {
  const s = monthSummary(all('tx'), month, config().categories);
  el.innerHTML = `
    <h1>Riepilogo del mese</h1>
    <div class="card"><input type="month" name="m" value="${month}"></div>
    <div class="card"><h2>${monthName(month)}</h2>
      <p>Avete speso <b class="out">${formatEuro(s.out)}</b> e incassato <b class="in">${formatEuro(s.in)}</b>:
      ${s.net >= 0 ? `avete risparmiato <b>${formatEuro(s.net)}</b> (${pct(s.rate)} delle entrate).` : `avete speso <b>${formatEuro(-s.net)}</b> più di quanto è entrato.`}</p></div>
    <div class="card"><h2>Cresciute di più rispetto alla media</h2>
      ${s.topGrowth.length ? `<div class="list">${s.topGrowth.map(d => `<div class="row"><span class="ico">${icon(d.cat)}</span>
        <span class="grow">${esc(d.cat)}<div class="muted">${formatEuro(d.cents)} contro ${formatEuro(d.avg)} di media</div></span>
        <b class="out">+${formatEuro(d.diff)}</b></div>`).join('')}</div>` : '<p class="muted">Nessuna categoria sopra la media. 👏</p>'}</div>
    <div class="card"><h2>🃏 Magic</h2><p>Spese ${formatEuro(s.magic.spent)} · vendite ${formatEuro(s.magic.earned)} ·
      netto <b class="${s.magic.net >= 0 ? 'in' : 'out'}">${formatEuro(s.magic.net)}</b></p></div>
    ${s.extraordinary.length ? `<div class="card"><h2>⚠️ Spese straordinarie</h2><div class="list">${s.extraordinary.map(t => txItem(t)).join('')}</div></div>` : ''}`;
  $('[name=m]', el).onchange = e => { month = e.target.value || month; location.hash = '#riepilogo?' + month; };
});
