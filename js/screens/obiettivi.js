import { route, esc, thisMonth, monthName, sheet, toast, $ } from '../ui.js';
import { all, put, remove } from '../db.js';
import { avgMonthlySaving, goalEta } from '../stats.js';
import { formatEuro, parseAmount } from '../money.js';

const fmtNum = c => (c ? (c / 100).toFixed(2).replace('.', ',') : '');

function edit(g = {}) {
  const s = sheet(`<h1>${g.id ? 'Modifica obiettivo' : 'Nuovo obiettivo'}</h1>
    <label>Nome<input name="name" value="${esc(g.name || '')}" placeholder="es. Fondo trasloco UK"></label>
    <label>Obiettivo €<input name="target" inputmode="decimal" value="${fmtNum(g.targetCents)}"></label>
    <label>Già messo da parte €<input name="saved" inputmode="decimal" value="${fmtNum(g.savedCents)}"></label>
    <button class="primary">Salva</button>${g.id ? '<button class="danger" data-del style="width:100%;margin-top:8px">Elimina</button>' : ''}`);
  $('.primary', s.el).onclick = () => {
    const name = $('[name=name]', s.el).value.trim(), targetCents = parseAmount($('[name=target]', s.el).value);
    const savedRaw = $('[name=saved]', s.el).value.trim(), savedCents = savedRaw ? parseAmount(savedRaw) : 0;
    if (!name || !targetCents || savedCents == null) return toast('Controlla nome e importi');
    put('goals', { ...g, name, targetCents, savedCents });
    s.close();
  };
  const del = $('[data-del]', s.el);
  if (del) del.onclick = () => { if (confirm('Eliminare l\'obiettivo?')) { remove('goals', g.id); s.close(); } };
}

route('obiettivi', el => {
  const avg = avgMonthlySaving(all('tx'), thisMonth()), goals = all('goals');
  el.innerHTML = `
    <div class="row between"><h1>🎯 Obiettivi</h1><button data-new>+ Nuovo</button></div>
    <p class="muted">Risparmio medio degli ultimi 6 mesi: <b>${formatEuro(avg)}</b> al mese.</p>
    ${goals.map(g => {
      const r = Math.min(1, g.savedCents / g.targetCents), eta = goalEta(g, avg, thisMonth());
      return `<div class="card" data-id="${esc(g.id)}"><div class="row between"><b>${esc(g.name)}</b><span class="muted">${Math.round(r * 100)}%</span></div>
        <div class="bar"><i style="width:${r * 100}%"></i></div>
        <div class="muted" style="margin-top:6px">${formatEuro(g.savedCents)} di ${formatEuro(g.targetCents)} ·
        ${r >= 1 ? 'raggiunto! 🎉' : eta ? 'al ritmo attuale: ' + monthName(eta) : 'risparmio medio negativo: nessuna stima'}</div></div>`;
    }).join('') || '<div class="card muted">Nessun obiettivo. Creane uno, ad esempio "Fondo trasloco UK".</div>'}`;
  el.addEventListener('click', e => {
    if (e.target.closest('[data-new]')) return edit();
    const c = e.target.closest('[data-id]');
    if (c) edit(goals.find(g => g.id === c.dataset.id));
  });
});
