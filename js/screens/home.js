import { route, esc, thisMonth, monthName, today, pct, sheet, toast, $ } from '../ui.js';
import { all, put, config } from '../db.js';
import { totals, savingsRate, budgetStatus, deviations, dueRecurring, extraCats, addMonths, search, inRange, wealthSeries } from '../stats.js';
import { formatEuro, parseAmount } from '../money.js';
import { txItem, icon, signed, wealthHero } from './common.js';

export function confirmRecurring(r) {
  const s = sheet(`<h1>${esc(r.desc)}</h1><p class="muted">${esc(r.cat)}${r.sub ? ' › ' + esc(r.sub) : ''}</p>
    <label>Importo €<input name="amount" inputmode="decimal" value="${(r.cents / 100).toFixed(2).replace('.', ',')}"></label>
    <button class="primary">Conferma</button>`);
  $('button', s.el).onclick = () => {
    const cents = parseAmount($('[name=amount]', s.el).value);
    if (!cents) return toast('Importo non valido');
    put('tx', { type: r.type, cents, cat: r.cat, sub: r.sub, desc: r.desc, date: today(), recurringId: r.id });
    s.close();
    toast('Registrata');
  };
}

route('home', el => {
  const tx = all('tx'), m = thisMonth(), extra = extraCats(config().categories);
  const t = totals(inRange(tx, m + '-01', m + '-31'));
  const due = dueRecurring(all('recurring'), tx, today());
  const budgets = budgetStatus(tx, m, config().budgets || {}, extra);
  const prev = addMonths(m, -1), devs = deviations(tx, prev, extra).slice(0, 5);

  el.innerHTML = `
    <div class="card hero" data-hero></div>
    <div class="section-title"><h2>${monthName(m)}</h2><a href="#riepilogo">Riepilogo ›</a></div>
    <div class="kpis">
      <div><span class="muted">Spese</span><b>${formatEuro(t.out)}</b></div>
      <div><span class="muted">Entrate</span><b>${formatEuro(t.in)}</b></div>
      <div><span class="muted">Risparmio</span><b class="${t.net >= 0 ? 'in' : 'out'}">${signed(t.net)}</b></div>
      <div><span class="muted">Tasso di risparmio</span><b>${pct(savingsRate(t))}</b></div>
    </div>
    ${due.length ? `<div class="section-title"><h2>Da confermare</h2></div><div class="card list">${due.map(r => `
      <div class="row"><span class="ico">${icon(r.cat)}</span><span class="grow ellipsis">${esc(r.desc)}<div class="muted">giorno ${r.day} · ${formatEuro(r.cents)}</div></span>
      <button data-rec="${esc(r.id)}">Conferma</button></div>`).join('')}</div>` : ''}
    ${budgets.length ? `<div class="section-title"><h2>Budget del mese</h2><a href="#impostazioni">Modifica ›</a></div><div class="card list">${budgets.map(b => `
      <div><div class="row between"><span>${esc(b.cat)}</span><span><b>${formatEuro(b.spent)}</b> <span class="muted">/ ${formatEuro(b.budget)}</span></span></div>
      <div class="bar ${b.level}"><i style="width:${Math.min(100, b.ratio * 100)}%"></i></div>
      <div class="muted ${b.level === 'over' ? 'out' : ''}">${b.level === 'over' ? 'Superato di ' + formatEuro(b.spent - b.budget) : 'Restano ' + formatEuro(b.budget - b.spent)}</div></div>`).join('')}</div>` : ''}
    <div class="section-title"><h2>${monthName(prev)} rispetto alla media</h2></div>
    <div class="card">
      ${devs.length ? `<div class="list">${devs.map(d => `<div class="row"><span class="ico">${icon(d.cat)}</span>
        <span class="grow">${esc(d.cat)}<div class="muted">${formatEuro(d.cents)} · media ${formatEuro(d.avg)}</div></span>
        <span style="text-align:right"><b class="${d.diff > 0 ? 'out' : 'in'}">${signed(d.diff)}</b>
        <div class="muted">${d.pct == null ? 'nuova' : (d.diff > 0 ? '▲ ' : '▼ ') + pct(Math.abs(d.pct))}</div></span></div>`).join('')}</div>`
        : '<p class="muted">In linea con gli ultimi 6 mesi.</p>'}
      <p class="muted" style="margin:8px 0 0">Media degli ultimi 6 mesi, spese straordinarie escluse.</p></div>
    <div class="section-title"><h2>Ultimi movimenti</h2><a href="#list">Tutti ›</a></div>
    <div class="card list">${search(tx, {}).slice(0, 5).map(x => txItem(x, { date: true })).join('') || '<p class="muted">Ancora nessun movimento: tocca + per iniziare.</p>'}</div>`;

  const hero = $('[data-hero]', el), series = wealthSeries(all('snapshots'));
  const drawHero = () => wealthHero(hero, series, drawHero);
  drawHero();
  el.addEventListener('click', e => {
    const id = e.target.dataset.rec;
    if (id) confirmRecurring(due.find(r => r.id === id));
  });
});
