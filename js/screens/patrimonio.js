import { route, esc, chart, css, euroTick, thisMonth, monthName, shortMonth, sheet, toast, $, $$ } from '../ui.js';
import { all, put } from '../db.js';
import { wealthSeries, wealthDelta, monthlySeries } from '../stats.js';
import { formatEuro, parseAmount } from '../money.js';

const signed = c => (c == null ? '—' : (c >= 0 ? '+' : '−') + formatEuro(Math.abs(c)));
const fmtNum = c => (c / 100).toFixed(2).replace('.', ',');

function updateForm(accounts, last) {
  const s = sheet(`<h1>Aggiorna saldi</h1>
    <label>Mese<input type="month" name="month" value="${thisMonth()}"></label>
    ${accounts.map(a => `<label>${esc(a.name)}<input inputmode="decimal" data-acc="${esc(a.id)}" value="${last?.balances?.[a.id] != null ? fmtNum(last.balances[a.id]) : ''}" placeholder="0,00"></label>`).join('')}
    <button class="primary">Salva fotografia</button>`);
  $('button', s.el).onclick = () => {
    const balances = {};
    for (const i of $$('[data-acc]', s.el)) {
      const v = i.value.trim();
      if (v === '' || v === '0') { balances[i.dataset.acc] = 0; continue; }
      const neg = v.startsWith('-'), c = parseAmount(neg ? v.slice(1) : v);
      if (c == null) return toast(`Importo non valido: ${i.previousSibling.textContent}`);
      balances[i.dataset.acc] = neg ? -c : c;
    }
    put('snapshots', { id: $('[name=month]', s.el).value, balances });
    s.close();
    toast('Patrimonio aggiornato');
  };
}

route('patrimonio', el => {
  const snaps = all('snapshots'), series = wealthSeries(snaps);
  const accounts = all('accounts').filter(a => a.active).sort((a, b) => a.order - b.order);
  const last = series.at(-1), lastSnap = last && snaps.find(s => s.id === last.month);
  const d = last ? wealthDelta(series, last.month) : {};
  el.innerHTML = `
    <h1>Patrimonio</h1>
    <div class="card"><span class="muted">${last ? 'Totale a ' + monthName(last.month) : 'Nessuna fotografia ancora'}</span>
      <div class="big">${formatEuro(last?.total || 0)}</div>
      ${d.prevMonth ? `<div class="muted">rispetto a ${monthName(d.prevMonth)}: <b>${signed(d.vsPrevMonth)}</b></div>` : ''}
      ${d.prevYear && d.prevYear !== d.prevMonth ? `<div class="muted">rispetto a ${monthName(d.prevYear)}: <b>${signed(d.vsPrevYear)}</b></div>` : ''}</div>
    <button class="primary" data-upd>Aggiorna saldi del mese</button>
    <div class="card" style="margin-top:12px"><h2>Andamento</h2><div class="chart-box"><canvas id="c-w"></canvas></div>
      <details><summary class="muted">Tabella</summary><table><tr><th>Mese</th><th>Totale</th></tr>
      ${[...series].reverse().map(s => `<tr><td>${monthName(s.month)}</td><td>${formatEuro(s.total)}</td></tr>`).join('')}</table></details></div>
    <div class="card"><h2>Per conto · ${last ? monthName(last.month) : ''}</h2><div class="list">
      ${lastSnap ? [...accounts.map(a => [a.name, lastSnap.balances?.[a.id] ?? 0]), ...Object.entries(lastSnap.legacy || {})]
        .map(([n, c]) => `<div class="row between"><span>${esc(n)}</span><b>${formatEuro(c)}</b></div>`).join('') : ''}</div></div>`;
  // Tutti i mesi sull'asse: i mesi senza fotografia restano un buco visibile.
  const months = series.length ? monthlySeries([], series[0].month, last.month).map(x => x.month) : [];
  const byM = Object.fromEntries(series.map(s => [s.month, s.total / 100]));
  chart($('#c-w', el), {
    type: 'line',
    data: { labels: months.map(m => `${shortMonth(m)} ${m.slice(2, 4)}`),
      datasets: [{ label: 'Patrimonio', data: months.map(m => byM[m] ?? null), spanGaps: true, tension: 0, borderColor: css('--s1'), backgroundColor: css('--s1'), pointRadius: 3 }] },
    options: { plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: euroTick } }, x: { grid: { display: false } } } },
  });
  $('[data-upd]', el).onclick = () => updateForm(accounts, lastSnap);
});
