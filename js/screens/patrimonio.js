import { route, esc, thisMonth, monthName, sheet, toast, $, $$ } from '../ui.js';
import { all, put } from '../db.js';
import { wealthSeries } from '../stats.js';
import { wealthHero } from './common.js';
import { formatEuro, parseAmount } from '../money.js';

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
  el.innerHTML = `
    <h1>Patrimonio</h1>
    <div class="card hero" data-hero></div>
    <button class="primary" data-upd>Aggiorna saldi del mese</button>
    <div class="section-title"><h2>Per conto</h2><span class="muted">${last ? monthName(last.month) : ''}</span></div>
    <div class="card list">${lastSnap ? [...accounts.map(a => [a.name, lastSnap.balances?.[a.id] ?? 0]), ...Object.entries(lastSnap.legacy || {})]
        .map(([n, c]) => `<div class="row between"><span>${esc(n)}</span><b>${formatEuro(c)}</b></div>`).join('') : '<p class="muted">Nessun saldo.</p>'}</div>
    <div class="section-title"><h2>Storico</h2></div>
    <div class="card"><table><tr><th>Mese</th><th>Totale</th></tr>
      ${[...series].reverse().map(s => `<tr><td>${monthName(s.month)}</td><td>${formatEuro(s.total)}</td></tr>`).join('')}</table></div>`;
  const hero = $('[data-hero]', el), drawHero = () => wealthHero(hero, series, drawHero);
  drawHero();
  $('[data-upd]', el).onclick = () => updateForm(accounts, lastSnap);
});
