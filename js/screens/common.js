// Pezzi di interfaccia condivisi tra le schermate.
import { catOf } from '../db.js';
import { formatEuro } from '../money.js';
import { esc, dateIt, chart, css, euroTick, shortMonth, monthName } from '../ui.js';
import { addMonths } from '../stats.js';

// Monogramma della categoria (es. "Vi" per Vitto), come i loghi nelle app di trading.
// Prima lettera + prima consonante successiva: Vitto "Vt", Viaggi "Vg" (mai uguali tra loro).
export function icon(cat) {
  const w = (cat || '?').replace(/[^\p{L}\p{N}]/gu, '');
  const c = w.slice(1).match(/[^aeiouàèéìòù\d]/i)?.[0] || w[1] || '';
  return esc(w[0]?.toUpperCase() + c.toLowerCase());
}
export const money = (cents, type) => `<span class="${type}">${type === 'in' ? '+' : type === 'out' ? '−' : ''}${formatEuro(cents)}</span>`;

export function txItem(t, { date = false } = {}) {
  const extra = catOf(t.cat)?.extraordinary ? ' <span class="tag extra">straordinaria</span>' : '';
  const gbp = t.gbpCents ? ` · ${(t.gbpCents / 100).toFixed(2).replace('.', ',')} £` : '';
  return `<a class="item" href="#add?id=${encodeURIComponent(t.id)}">
    <span class="ico">${icon(t.cat)}</span>
    <span class="grow"><div class="ellipsis">${esc(t.desc || t.sub || t.cat)}${extra}</div>
      <div class="muted ellipsis">${esc(t.cat)}${t.sub ? ' › ' + esc(t.sub) : ''}${date ? ' · ' + dateIt(t.date) : ''}${gbp}</div></span>
    ${money(t.cents, t.type)}</a>`;
}

export function groupByDay(txs) {
  let html = '', day = '';
  for (const t of txs) {
    if (t.date !== day) { day = t.date; html += `<div class="day">${dateIt(day)}</div>`; }
    html += txItem(t);
  }
  return html;
}

export const back = () => (history.length > 1 ? history.back() : (location.hash = '#home'));

export const signed = c => (c > 0 ? '+' : c < 0 ? '−' : '') + formatEuro(Math.abs(c));

// Patrimonio: numero grande, variazione nel periodo, grafico ad area e selettore 6M/1A/2A/MAX.
const PERIODS = [['6M', 6], ['1A', 12], ['2A', 24], ['MAX', 0]];
let period = '1A';
export function wealthHero(el, series, onPeriod) {
  if (!series.length) {
    el.innerHTML = `<span class="label">Patrimonio</span><div class="big">—</div>
      <a href="#patrimonio">Inserisci i saldi dei conti ›</a>`;
    return;
  }
  const last = series.at(-1), n = PERIODS.find(p => p[0] === period)[1];
  const from = n ? addMonths(last.month, -n) : series[0].month;
  const base = series.filter(s => s.month <= from).at(-1) || series[0];
  const shown = series.filter(s => s.month >= base.month); // parte dal mese di confronto
  const d = last.total - base.total, pctv = base.total ? d / Math.abs(base.total) : null;
  el.innerHTML = `<span class="label">Patrimonio · ${monthName(last.month)}</span>
    <div class="big">${formatEuro(last.total)}</div>
    <div class="delta ${d >= 0 ? 'in' : 'out'}">${d >= 0 ? '▲' : '▼'} ${signed(d)}${pctv == null ? '' : ` (${(pctv * 100).toFixed(1).replace('.', ',')}%)`}
      <span class="muted">da ${monthName(base.month)}</span></div>
    <div class="chart-box hero-chart"><canvas></canvas></div>
    <div class="pills">${PERIODS.map(([l]) => `<button data-p="${l}" class="${l === period ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  // Tutti i mesi sull'asse: i mesi senza fotografia restano un tratto dritto.
  const months = [];
  for (let m = shown[0].month; m <= last.month; m = addMonths(m, 1)) months.push(m);
  const byM = Object.fromEntries(series.map(s => [s.month, s.total / 100]));
  const canvas = el.querySelector('canvas'), color = css('--primary');
  const g = canvas.getContext('2d').createLinearGradient(0, 0, 0, 170);
  g.addColorStop(0, color + '33'); g.addColorStop(1, color + '00');
  chart(canvas, {
    type: 'line',
    data: { labels: months.map(m => `${shortMonth(m)} ${m.slice(2, 4)}`),
      datasets: [{ label: 'Patrimonio', data: months.map(m => byM[m] ?? null), spanGaps: true, tension: 0, borderColor: color, backgroundColor: g, fill: true }] },
    options: { plugins: { legend: { display: false } }, interaction: { mode: 'index', intersect: false },
      scales: { x: { display: false }, y: { display: false, grace: '10%' } } },
  });
  el.querySelector('.pills').onclick = e => { const p = e.target.dataset.p; if (p) { period = p; onPeriod(); } };
}
