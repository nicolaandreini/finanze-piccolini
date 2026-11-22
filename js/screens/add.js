import { route, esc, $, $$, toast, today, sheet } from '../ui.js';
import { all, get, put, remove, config } from '../db.js';
import { parseAmount, gbpToEur, formatEuro } from '../money.js';
import { getRate } from '../rate.js';
import { back } from './common.js';

const fmtNum = c => (c / 100).toFixed(2).replace('.', ',');

// Categorie del tipo scelto, le più usate negli ultimi 90 giorni prima.
function catsFor(type) {
  const since = new Date(Date.now() - 90 * 864e5).toLocaleDateString('sv-SE');
  const used = {};
  for (const t of all('tx')) if (t.type === type && t.date >= since) used[t.cat] = (used[t.cat] || 0) + 1;
  return config().categories.filter(c => c.type === type || c.type === 'both')
    .sort((a, b) => (used[b.name] || 0) - (used[a.name] || 0));
}

route('add', (el, q) => {
  const old = q.get('id') && get('tx', q.get('id'));
  const f = old
    ? { ...old, cur: old.gbpCents ? 'GBP' : 'EUR', amount: fmtNum(old.gbpCents || old.cents), rate: old.rate ? String(old.rate).replace('.', ',') : '' }
    : { type: 'out', cur: 'EUR', amount: '', rate: '', cat: '', sub: '', desc: '', date: today() };
  if (!f.cat) f.cat = catsFor(f.type)[0]?.name || '';

  const rateNum = () => Number(String(f.rate).replace(',', '.')) || null;
  const cents = () => {
    const a = parseAmount(f.amount);
    if (a == null) return null;
    return f.cur === 'GBP' ? (rateNum() ? gbpToEur(a, rateNum()) : null) : a;
  };

  function draw() {
    const cats = catsFor(f.type);
    if (!cats.some(c => c.name === f.cat)) { f.cat = cats[0]?.name || ''; f.sub = ''; }
    const subs = cats.find(c => c.name === f.cat)?.subs || [];
    el.innerHTML = `
      <div class="row between"><h1>${old ? 'Modifica' : 'Nuovo movimento'}</h1><button data-close>Annulla</button></div>
      <div class="seg" data-type>
        <button data-v="out" class="${f.type === 'out' ? 'on' : ''}">Uscita</button>
        <button data-v="in" class="${f.type === 'in' ? 'on' : ''}">Entrata</button></div>
      <div class="card" style="margin-top:12px">
        <div class="row"><input class="amount grow" name="amount" inputmode="decimal" placeholder="0,00" value="${esc(f.amount)}" autocomplete="off">
          <div class="seg" data-cur style="width:96px"><button data-v="EUR" class="${f.cur === 'EUR' ? 'on' : ''}">€</button><button data-v="GBP" class="${f.cur === 'GBP' ? 'on' : ''}">£</button></div></div>
        ${f.cur === 'GBP' ? `<div class="row" style="margin-top:8px"><label class="grow">Cambio 1 £ =<input name="rate" inputmode="decimal" value="${esc(f.rate)}" placeholder="es. 1,19"></label><div class="muted" data-rate-info></div></div>` : ''}
        <div class="muted" data-preview style="text-align:center"></div>
      </div>
      <h2>Categoria</h2>
      <div class="chips" data-cat>${cats.map(c => `<button data-v="${esc(c.name)}" class="${c.name === f.cat ? 'on' : ''}">${c.icon} ${esc(c.name)}</button>`).join('')}</div>
      ${subs.length ? `<h2 style="margin-top:14px">Sottocategoria</h2><div class="chips" data-sub>${subs.map(s => `<button data-v="${esc(s)}" class="${s === f.sub ? 'on' : ''}">${esc(s)}</button>`).join('')}</div>` : ''}
      <div class="card" style="margin-top:14px">
        <label>Descrizione<input name="desc" value="${esc(f.desc)}" placeholder="es. sushi" autocomplete="off"></label>
        <label>Data<input name="date" type="date" value="${esc(f.date)}"></label>
      </div>
      <button class="primary" data-save>Salva</button>
      ${old ? '<button class="danger" data-del style="width:100%;margin-top:8px">Elimina movimento</button>' : ''}`;
    update();
    if (!old) $('[name=amount]', el).focus();
  }

  function update() {
    const c = cents();
    const prev = $('[data-preview]', el);
    prev.textContent = f.cur === 'GBP' && c ? `= ${formatEuro(c)}` : f.cur === 'GBP' && !rateNum() ? 'Inserisci il cambio per salvare' : '';
    $('[data-save]', el).disabled = !c || !f.cat || !f.date;
  }

  async function loadRate() {
    const info = () => $('[data-rate-info]', el);
    if (info()) info().textContent = '…';
    const r = await getRate();
    if (!f.rate && r.rate) { f.rate = String(r.rate).replace('.', ','); const i = $('[name=rate]', el); if (i) i.value = f.rate; }
    if (info()) info().textContent = r.rate ? (r.stale ? `ultimo noto (${r.date})` : `BCE ${r.date}`) : 'offline';
    update();
  }

  el.addEventListener('input', e => { f[e.target.name] = e.target.value; update(); });
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const group = b.parentElement.dataset;
    if ('type' in group) { f.type = b.dataset.v; draw(); }
    else if ('cur' in group) { f.cur = b.dataset.v; draw(); if (f.cur === 'GBP') loadRate(); }
    else if ('cat' in group) { if (f.cat !== b.dataset.v) { f.cat = b.dataset.v; f.sub = ''; } draw(); }
    else if ('sub' in group) { f.sub = f.sub === b.dataset.v ? '' : b.dataset.v; draw(); }
    else if ('close' in b.dataset) back();
    else if ('save' in b.dataset) save();
    else if ('del' in b.dataset && confirm('Eliminare questo movimento?')) { remove('tx', old.id); toast('Eliminato'); back(); }
  });

  function save() {
    const c = cents();
    if (!c) return;
    const doc = { ...(old || {}), type: f.type, cents: c, cat: f.cat, sub: f.sub, desc: f.desc.trim(), date: f.date };
    if (f.cur === 'GBP') Object.assign(doc, { gbpCents: parseAmount(f.amount), rate: rateNum() });
    else { delete doc.gbpCents; delete doc.rate; }
    put('tx', doc);
    toast(old ? 'Modificato' : `Salvato: ${formatEuro(c)}`);
    back();
  }

  draw();
  if (f.cur === 'GBP' && !f.rate) loadRate();
});
