import { route, esc } from '../ui.js';
import { all, config } from '../db.js';
import { extraCats, search } from '../stats.js';
import { formatEuro } from '../money.js';
import { txItem } from './common.js';

route('straordinarie', el => {
  const extra = extraCats(config().categories);
  const tx = search(all('tx').filter(t => extra.has(t.cat) && t.type === 'out'), {});
  const years = [...new Set(tx.map(t => t.date.slice(0, 4)))];
  el.innerHTML = `<h1>⚠️ Spese straordinarie</h1>
    <p class="muted">Contano nei totali e nel risparmio, ma non nelle medie, nei confronti e nei budget.</p>
    ${years.map(y => {
      const ys = tx.filter(t => t.date.startsWith(y));
      return `<div class="card"><div class="row between"><h2>${esc(y)}</h2><b class="out">${formatEuro(ys.reduce((a, t) => a + t.cents, 0))}</b></div>
        <div class="list">${ys.map(t => txItem(t, { date: true })).join('')}</div></div>`;
    }).join('') || '<div class="card muted">Nessuna spesa straordinaria.</div>'}`;
});
