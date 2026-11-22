import { route, esc, sheet, toast, $ } from '../ui.js';
import { all, put, remove, config } from '../db.js';
import { formatEuro, parseAmount } from '../money.js';
import { icon } from './common.js';

const fmtNum = c => (c ? (c / 100).toFixed(2).replace('.', ',') : '');

function edit(r = { type: 'out', day: 1, active: true }) {
  const cats = config().categories;
  const subsOf = (cat, sel) => (cats.find(c => c.name === cat)?.subs || []).map(s => `<option ${s === sel ? 'selected' : ''}>${esc(s)}</option>`).join('');
  const s = sheet(`<h1>${r.id ? 'Modifica' : 'Nuova'} spesa ricorrente</h1>
    <label>Descrizione<input name="desc" value="${esc(r.desc || '')}" placeholder="es. Rata auto"></label>
    <label>Importo €<input name="amount" inputmode="decimal" value="${fmtNum(r.cents)}"></label>
    <label>Tipo<select name="type"><option value="out" ${r.type === 'out' ? 'selected' : ''}>Uscita</option><option value="in" ${r.type === 'in' ? 'selected' : ''}>Entrata</option></select></label>
    <label>Categoria<select name="cat">${cats.map(c => `<option ${c.name === r.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <label>Sottocategoria<select name="sub"><option value="">—</option>${subsOf(r.cat || cats[0].name, r.sub)}</select></label>
    <label>Giorno del mese (1–28)<input name="day" type="number" min="1" max="28" value="${r.day}"></label>
    <label class="row"><input name="active" type="checkbox" style="width:auto" ${r.active ? 'checked' : ''}> Attiva</label>
    <button class="primary">Salva</button>${r.id ? '<button class="danger" data-del style="width:100%;margin-top:8px">Elimina</button>' : ''}`);
  const v = n => $(`[name=${n}]`, s.el);
  v('cat').onchange = () => { v('sub').innerHTML = `<option value="">—</option>${subsOf(v('cat').value)}`; };
  $('.primary', s.el).onclick = () => {
    const cents = parseAmount(v('amount').value), day = Number(v('day').value);
    if (!v('desc').value.trim() || !cents || !(day >= 1 && day <= 28)) return toast('Controlla descrizione, importo e giorno');
    put('recurring', { ...r, desc: v('desc').value.trim(), cents, type: v('type').value, cat: v('cat').value, sub: v('sub').value, day, active: v('active').checked });
    s.close();
  };
  const del = $('[data-del]', s.el);
  if (del) del.onclick = () => { if (confirm('Eliminare?')) { remove('recurring', r.id); s.close(); } };
}

route('ricorrenti', el => {
  const rec = all('recurring').sort((a, b) => a.day - b.day);
  el.innerHTML = `<div class="row between"><h1>🔁 Ricorrenti</h1><button data-new>+ Nuova</button></div>
    <p class="muted">Ogni mese, dal giorno indicato, compaiono in Home da confermare con un tocco.</p>
    <div class="card list">${rec.map(r => `<a class="item" data-id="${esc(r.id)}"><span class="ico">${icon(r.cat)}</span>
      <span class="grow">${esc(r.desc)}${r.active ? '' : ' <span class="tag">in pausa</span>'}<div class="muted">giorno ${r.day} · ${esc(r.cat)}${r.sub ? ' › ' + esc(r.sub) : ''}</div></span>
      <b class="${r.type}">${formatEuro(r.cents)}</b></a>`).join('') || '<p class="muted">Nessuna spesa ricorrente. Aggiungi rata auto, abbonamenti, affitto…</p>'}</div>`;
  el.addEventListener('click', e => {
    if (e.target.closest('[data-new]')) return edit();
    const a = e.target.closest('[data-id]');
    if (a) edit(rec.find(r => r.id === a.dataset.id));
  });
});
