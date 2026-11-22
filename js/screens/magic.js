import { route, chart, css, euroTick, thisMonth, shortMonth, $ } from '../ui.js';
import { all } from '../db.js';
import { magicNet, cumulativeNet, search } from '../stats.js';
import { formatEuro } from '../money.js';
import { groupByDay } from './common.js';

const box = (title, n) => `<div><span class="muted">${title}</span><b style="display:block" class="${n.net >= 0 ? 'in' : 'out'}">${n.net >= 0 ? '+' : '−'}${formatEuro(Math.abs(n.net))}</b>
  <div class="muted">spese ${formatEuro(n.spent)} · vendite ${formatEuro(n.earned)}</div></div>`;

route('magic', el => {
  const mtx = all('tx').filter(t => t.cat === 'Magic'), m = thisMonth(), y = m.slice(0, 4);
  const cum = cumulativeNet(mtx);
  el.innerHTML = `
    <h1>🃏 Magic</h1>
    <div class="kpis">${box('Questo mese', magicNet(mtx.filter(t => t.date.startsWith(m))))}${box('Anno ' + y, magicNet(mtx.filter(t => t.date.startsWith(y))))}</div>
    <div class="card" style="margin-top:10px">${box('Da sempre', magicNet(mtx))}</div>
    <div class="card"><h2>Bilancio netto cumulato</h2><div class="chart-box"><canvas id="c-m"></canvas></div>
      <p class="muted">Sopra lo zero: le vendite hanno ripagato gli acquisti.</p></div>
    <div class="card list">${groupByDay(search(mtx, {})) || '<p class="muted">Nessun movimento Magic.</p>'}</div>`;
  chart($('#c-m', el), {
    type: 'line',
    data: { labels: cum.map(c => `${shortMonth(c.month)} ${c.month.slice(2, 4)}`),
      datasets: [{ label: 'Netto', data: cum.map(c => c.net / 100), borderColor: css('--s1'), backgroundColor: css('--s1'), pointRadius: 3 }] },
    options: { plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: euroTick } }, x: { grid: { display: false } } } },
  });
});
