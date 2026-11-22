import { route, esc, chart, css, euroTick, thisMonth, today, monthName, shortMonth, pct, $ } from '../ui.js';
import { all, config } from '../db.js';
import { inRange, totals, savingsRate, byCategory, monthlySeries, extraCats, addMonths, monthsBetween, categoryAverages } from '../stats.js';
import { formatEuro } from '../money.js';
import { icon } from './common.js';

const p = { mode: 'month', month: thisMonth(), year: thisMonth().slice(0, 4), from: '', to: '' };
const eur = c => c / 100;

function range() {
  if (p.mode === 'month') return [p.month + '-01', p.month + '-31', `${monthName(p.month)}`];
  if (p.mode === 'year') return [p.year + '-01-01', p.year + '-12-31', p.year];
  // Senza date: dal primo movimento a oggi (mai date sentinella come 9999).
  const first = all('tx').reduce((a, t) => (t.date < a ? t.date : a), today());
  return [p.from || first, p.to || today(), 'periodo scelto'];
}

route('analisi', el => {
  const tx = all('tx'), cats = config().categories, extra = extraCats(cats);
  const years = [...new Set(tx.map(t => t.date.slice(0, 4)))].sort().reverse();
  if (!years.includes(p.year)) years.unshift(p.year);
  const [from, to, label] = range();
  const sel = inRange(tx, from, to), t = totals(sel);
  const extraOut = sel.filter(x => x.type === 'out' && extra.has(x.cat)).reduce((a, x) => a + x.cents, 0);
  const outCats = byCategory(sel, 'out'), inCats = byCategory(sel, 'in');
  const endM = p.mode === 'month' ? p.month : p.mode === 'year' ? `${p.year}-12` : to.slice(0, 7);
  const startM = p.mode === 'year' ? `${p.year}-01` : p.mode === 'custom' ? from.slice(0, 7) : addMonths(endM, -11);
  const series = monthlySeries(tx, startM, endM);
  const y = (p.mode === 'year' ? p.year : endM.slice(0, 4)), py = String(y - 1);
  const yNow = monthlySeries(tx, `${y}-01`, `${y}-12`), yPrev = monthlySeries(tx, `${py}-01`, `${py}-12`);
  const max = outCats[0]?.cents || 1;
  // Medie: nel mese, media dei 6 mesi precedenti (straordinarie escluse); in anno/periodo, media per mese trascorso.
  const now = today(), nMonths = p.mode === 'month' ? 1 : monthsBetween(from.slice(0, 7), (to < now ? to : now).slice(0, 7)).length || 1;
  const avg6 = p.mode === 'month' ? categoryAverages(tx, p.month, extra) : null;
  if (avg6) for (const cat of Object.keys(avg6)) if (!outCats.some(c => c.cat === cat)) outCats.push({ cat, cents: 0, subs: [] });
  const avgLine = c => {
    if (!avg6) return `media ${formatEuro(Math.round(c.cents / nMonths))} al mese`;
    const a = avg6[c.cat];
    if (a == null) return extra.has(c.cat) ? 'esclusa dalle medie' : 'nessuna media';
    const d = c.cents - a;
    return `media ${formatEuro(a)} · <span class="${d > 0 ? 'out' : 'in'}">${d > 0 ? '▲' : '▼'} ${formatEuro(Math.abs(d))}</span>`;
  };
  const avgTotal = avg6 ? Object.values(avg6).reduce((a, b) => a + b, 0) : Math.round(t.out / nMonths);

  el.innerHTML = `
    <h1>Analisi</h1>
    <div class="seg" data-mode>${[['month', 'Mese'], ['year', 'Anno'], ['custom', 'Periodo']].map(([v, l]) => `<button data-v="${v}" class="${p.mode === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="card" style="margin-top:10px">${
      p.mode === 'month' ? `<input type="month" name="month" value="${p.month}">`
      : p.mode === 'year' ? `<select name="year">${years.map(v => `<option ${v === p.year ? 'selected' : ''}>${v}</option>`).join('')}</select>`
      : `<div class="row"><label class="grow">Dal<input type="date" name="from" value="${from}"></label><label class="grow">Al<input type="date" name="to" value="${to}"></label></div>`}</div>
    <div class="kpis">
      <div><span class="muted">Spese</span><b>${formatEuro(t.out)}</b></div>
      <div><span class="muted">Entrate</span><b>${formatEuro(t.in)}</b></div>
      <div><span class="muted">Risparmio</span><b class="${t.net >= 0 ? 'in' : 'out'}">${formatEuro(t.net)}</b></div>
      <div><span class="muted">Tasso di risparmio</span><b>${pct(savingsRate(t))}</b></div>
      <div><span class="muted">${avg6 ? 'Spesa media (6 mesi prima)' : `Spesa media al mese (${nMonths} mesi)`}</span><b>${formatEuro(avgTotal)}</b></div>
    </div>
    ${extraOut ? `<p class="muted">Di cui spese straordinarie: <b>${formatEuro(extraOut)}</b> · senza: ${formatEuro(t.out - extraOut)}</p>` : ''}
    <div class="card" style="margin-top:12px"><h2>Spese per categoria · ${esc(label)}</h2>${avg6 ? '<p class="muted" style="margin:-4px 0 4px">Confronto con la media dei 6 mesi precedenti</p>' : ''}
      ${outCats.length ? `<div class="list">${outCats.map(c => `<details><summary class="row">
          <span class="ico">${icon(c.cat)}</span><span class="grow">${esc(c.cat)}${extra.has(c.cat) ? ' <span class="tag extra">straordinaria</span>' : ''}
          <div class="bar"><i style="width:${(c.cents / max) * 100}%"></i></div><div class="muted">${avgLine(c)}</div></span>
          <span style="text-align:right"><b>${formatEuro(c.cents)}</b><div class="muted">${pct(c.cents / t.out)}</div></span></summary>
          <table>${c.subs.map(s => `<tr><td>${esc(s.sub || '—')}</td><td>${formatEuro(s.cents)}</td><td class="muted">${pct(s.cents / c.cents)}</td></tr>`).join('')}</table></details>`).join('')}</div>`
        : '<p class="muted">Nessuna spesa nel periodo.</p>'}
    </div>
    <div class="card"><h2>Andamento mensile</h2><div class="chart-box"><canvas id="c-month"></canvas></div>
      <details><summary class="muted">Tabella</summary><table><tr><th>Mese</th><th>Entrate</th><th>Spese</th><th>Saldo</th></tr>
      ${series.map(s => `<tr><td>${monthName(s.month)}</td><td>${formatEuro(s.in)}</td><td>${formatEuro(s.out)}</td><td>${formatEuro(s.net)}</td></tr>`).join('')}</table></details></div>
    <div class="card"><h2>Spese ${y} contro ${py}</h2><div class="chart-box"><canvas id="c-year"></canvas></div>
      <p class="muted">Totale ${y}: <b>${formatEuro(yNow.reduce((a, s) => a + s.out, 0))}</b> · ${py}: <b>${formatEuro(yPrev.reduce((a, s) => a + s.out, 0))}</b></p></div>
    <div class="card"><h2>Entrate per voce · ${esc(label)}</h2><div class="list">${inCats.flatMap(c => c.subs.map(s => `
      <div class="row between"><span>${icon(c.cat)} ${esc(c.cat === 'Entrate' ? s.sub || 'Entrate' : c.cat + ' › ' + (s.sub || '—'))}</span><b>${formatEuro(s.cents)}</b></div>`)).join('') || '<p class="muted">Nessuna entrata.</p>'}</div></div>`;

  const s1 = css('--s1'), s2 = css('--s2'), ink = css('--text');
  chart($('#c-month', el), {
    data: {
      labels: series.map(s => shortMonth(s.month)),
      datasets: [
        { type: 'bar', label: 'Entrate', data: series.map(s => eur(s.in)), backgroundColor: s1 },
        { type: 'bar', label: 'Spese', data: series.map(s => eur(s.out)), backgroundColor: s2 },
        { type: 'line', label: 'Saldo', data: series.map(s => eur(s.net)), borderColor: ink, borderDash: [4, 3] },
      ],
    },
    options: { interaction: { mode: 'index', intersect: false }, scales: { y: { ticks: { callback: euroTick } }, x: { grid: { display: false } } } },
  });
  chart($('#c-year', el), {
    type: 'line',
    data: {
      labels: yNow.map(s => shortMonth(s.month)),
      datasets: [
        { label: y, data: yNow.map(s => (s.month <= thisMonth() ? eur(s.out) : null)), borderColor: s1, backgroundColor: s1 },
        { label: py, data: yPrev.map(s => eur(s.out)), borderColor: s2, backgroundColor: s2 },
      ],
    },
    options: { interaction: { mode: 'index', intersect: false }, scales: { y: { ticks: { callback: euroTick } }, x: { grid: { display: false } } } },
  });

  el.addEventListener('click', e => {
    const b = e.target.closest('[data-mode] button');
    if (b) { p.mode = b.dataset.v; location.hash = '#analisi?' + p.mode; }
  });
  el.addEventListener('change', e => {
    if (e.target.name in p) { p[e.target.name] = e.target.value; location.hash = `#analisi?${Date.now()}`; }
  });
});
