import { route, esc, sheet, toast, $, $$ } from '../ui.js';
import { all, put, putMany, config, state, logout, demo } from '../db.js';
import { toBackup, validateBackup, exportXlsx, download } from '../backup.js';
import { COLLECTIONS } from '../store.js';
import { formatEuro, parseAmount } from '../money.js';

const saveConfig = patch => put('config', { ...config(), ...patch });
const fmtNum = c => (c ? (c / 100).toFixed(2).replace('.', ',') : '');

// Modifica di una categoria: rinominare categoria o sottocategoria aggiorna anche i movimenti passati.
function editCategory(idx) {
  const cats = structuredClone(config().categories), isNew = idx == null;
  const c = isNew ? { name: '', icon: '🏷️', type: 'out', subs: [] } : cats[idx];
  const s = sheet(`<h1>${isNew ? 'Nuova categoria' : 'Modifica categoria'}</h1>
    <div class="row"><label style="width:80px">Icona<input name="icon" value="${esc(c.icon)}"></label><label class="grow">Nome<input name="name" value="${esc(c.name)}"></label></div>
    <label>Tipo<select name="type">${[['out', 'Uscite'], ['in', 'Entrate'], ['both', 'Entrambe']].map(([v, l]) => `<option value="${v}" ${c.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="row"><input name="extra" type="checkbox" style="width:auto" ${c.extraordinary ? 'checked' : ''}> Straordinaria (esclusa da medie e budget)</label>
    <h2>Sottocategorie</h2><p class="muted">Svuota un campo per toglierla (i movimenti passati restano).</p>
    ${c.subs.map(x => `<input data-old="${esc(x)}" value="${esc(x)}" style="margin-bottom:6px">`).join('')}
    <input data-old="" placeholder="+ nuova sottocategoria" style="margin-bottom:12px">
    <button class="primary">Salva</button>`);
  $('.primary', s.el).onclick = async () => {
    const name = $('[name=name]', s.el).value.trim();
    if (!name) return toast('Serve un nome');
    if (cats.some((x, i) => x.name === name && i !== idx)) return toast('Esiste già una categoria con questo nome');
    const renamed = {}, subs = [];
    for (const i of $$('[data-old]', s.el)) {
      const v = i.value.trim(), old = i.dataset.old;
      if (v && !subs.includes(v)) subs.push(v);
      if (old && v && v !== old) renamed[old] = v;
    }
    const next = { ...c, name, icon: $('[name=icon]', s.el).value.trim() || '🏷️', type: $('[name=type]', s.el).value, subs };
    if ($('[name=extra]', s.el).checked) next.extraordinary = true; else delete next.extraordinary;
    if (isNew) cats.push(next); else cats[idx] = next;
    const oldName = c.name, budgets = { ...config().budgets };
    if (!isNew && oldName !== name && oldName in budgets) { budgets[name] = budgets[oldName]; delete budgets[oldName]; }
    saveConfig({ categories: cats, budgets });
    if (!isNew && (oldName !== name || Object.keys(renamed).length)) {
      const fix = d => ({ ...d, cat: name, sub: renamed[d.sub] || d.sub });
      await putMany('tx', all('tx').filter(t => t.cat === oldName).map(fix));
      await putMany('recurring', all('recurring').filter(t => t.cat === oldName).map(fix));
    }
    s.close();
    toast('Categoria salvata');
  };
}

function editAccount(a = { name: '', active: true, order: all('accounts').length }) {
  const s = sheet(`<h1>${a.id ? 'Modifica conto' : 'Nuovo conto'}</h1>
    <label>Nome<input name="name" value="${esc(a.name)}"></label>
    <label class="row"><input name="active" type="checkbox" style="width:auto" ${a.active ? 'checked' : ''}> Attivo (togli la spunta per archiviarlo)</label>
    <button class="primary">Salva</button>`);
  $('.primary', s.el).onclick = () => {
    const name = $('[name=name]', s.el).value.trim();
    if (!name) return toast('Serve un nome');
    put('accounts', { ...a, name, active: $('[name=active]', s.el).checked });
    s.close();
  };
}

async function restoreFrom(file) {
  let b;
  try { b = JSON.parse(await file.text()); } catch { return toast('Il file non è un JSON valido'); }
  const errs = validateBackup(b);
  if (errs.length) return alert('Backup non valido:\n' + errs.slice(0, 10).join('\n'));
  if (!confirm(`Ripristinare ${b.tx.length} movimenti, ${b.snapshots.length} fotografie del patrimonio, ${b.accounts.length} conti?\nI dati con lo stesso id vengono sovrascritti, gli altri restano.`)) return;
  toast('Ripristino in corso…');
  try {
    for (const c of COLLECTIONS) await putMany(c, b[c]);
    toast(`Ripristinati ${b.tx.length} movimenti`);
  } catch (e) { alert('Ripristino non completato: ' + (e.code || e.message)); }
}

route('impostazioni', el => {
  const cfg = config(), cats = cfg.categories;
  const accounts = all('accounts').sort((a, b) => a.order - b.order);
  el.innerHTML = `
    <h1>⚙️ Impostazioni</h1>
    <div class="card"><div class="row between"><h2>Categorie</h2><button data-newcat>+ Nuova</button></div>
      <div class="list">${cats.map((c, i) => `<div class="row"><span class="ico">${c.icon}</span>
        <a class="grow" data-cat="${i}">${esc(c.name)}${c.extraordinary ? ' <span class="tag extra">straordinaria</span>' : ''}<div class="muted ellipsis">${c.subs.map(esc).join(', ') || '—'}</div></a>
        ${i ? `<button data-up="${i}" aria-label="Sposta su">↑</button>` : ''}</div>`).join('')}</div></div>
    <div class="card"><h2>Budget mensili</h2><p class="muted">Lascia vuoto per non avere un budget.</p>
      ${cats.filter(c => c.type !== 'in' && !c.extraordinary).map(c => `<label>${c.icon} ${esc(c.name)}<input inputmode="decimal" data-budget="${esc(c.name)}" value="${fmtNum(cfg.budgets?.[c.name])}" placeholder="nessuno"></label>`).join('')}</div>
    <div class="card"><div class="row between"><h2>Conti del patrimonio</h2><button data-newacc>+ Nuovo</button></div>
      <div class="list">${accounts.map(a => `<a class="item" data-acc="${esc(a.id)}"><span class="grow">${esc(a.name)}</span>${a.active ? '' : '<span class="tag">archiviato</span>'}</a>`).join('')}</div></div>
    <div class="card"><h2>Dati</h2>
      <button data-xlsx style="width:100%;margin-bottom:8px">📊 Esporta in Excel</button>
      <button data-json style="width:100%;margin-bottom:8px">💾 Scarica backup completo</button>
      <label style="margin:0"><span class="muted">♻️ Ripristina da backup (.json)</span><input type="file" accept=".json,application/json" data-restore></label></div>
    <div class="card"><button class="danger" data-logout style="width:100%">Esci${demo ? ' (demo)' : ''}</button></div>`;

  el.addEventListener('click', e => {
    const t = e.target.closest('button, a');
    if (!t) return;
    const d = t.dataset;
    if ('newcat' in d) editCategory();
    else if (d.cat) editCategory(Number(d.cat));
    else if (d.up) { const c = [...cats], i = Number(d.up); [c[i - 1], c[i]] = [c[i], c[i - 1]]; saveConfig({ categories: c }); }
    else if ('newacc' in d) editAccount();
    else if (d.acc) editAccount(accounts.find(a => a.id === d.acc));
    else if ('xlsx' in d) exportXlsx(state, accounts).catch(x => toast('Esportazione non riuscita: ' + x.message));
    else if ('json' in d) download(`finanze-backup-${new Date().toLocaleDateString('sv-SE')}.json`, JSON.stringify(toBackup(state)));
    else if ('logout' in d) logout();
  });
  el.addEventListener('change', e => {
    const b = e.target.dataset.budget;
    if (b != null) {
      const v = e.target.value.trim(), cents = v ? parseAmount(v) : null, budgets = { ...config().budgets };
      if (v && !cents) return toast('Importo non valido');
      if (cents) budgets[b] = cents; else delete budgets[b];
      saveConfig({ budgets });
      toast(cents ? `Budget ${b}: ${formatEuro(cents)}` : `Budget ${b} tolto`);
    }
    if (e.target.matches('[data-restore]') && e.target.files[0]) restoreFrom(e.target.files[0]);
  });
});
