// Pezzi comuni alle linguette di Investimenti.
import { esc, sheet } from '../ui.js';
import { config, put } from '../db.js';
import { withDefaults } from '../invest.js';
import { help, HELP } from '../help-invest.js';

export { help };
// Apre la spiegazione di un tasto ? (anche dentro un foglio: chiamarla dal listener del foglio).
export function showHelp(e) {
  const h = e.target.closest('[data-help]');
  if (!h) return false;
  const x = HELP[h.dataset.help];
  sheet(`<h1>${esc(x.title)}</h1><h2>Cos'è</h2><p>${esc(x.what)}</p><h2>Da dove vengono i dati</h2><p class="muted">${esc(x.data)}</p>`);
  return true;
}
export const fmtNum = c => (c ? (c / 100).toFixed(2).replace('.', ',') : '');
export const euro0 = c => `${Math.round(c / 100).toLocaleString('it-IT')} €`; // senza centesimi: stime
export const pct1 = x => `${(x * 100).toFixed(1).replace('.', ',')}%`;
export const pct2 = x => `${(x * 100).toFixed(2).replace('.', ',')}%`;
export const invest = () => withDefaults(config().invest);
export const saveInvest = patch => put('config', { ...config(), invest: { ...invest(), ...patch } });

// Titolo di sezione con tasto ?; `right` = link o nota a destra.
export const title = (h, key, right = '') => `<div class="section-title"><h2>${h} ${help(key)}</h2>${right}</div>`;

export const bars = rows => rows.map(r => `<div><div class="row between"><span>${esc(r.name)}</span><b>${pct1(r.weight)}</b></div>
  <div class="bar"><i style="width:${Math.min(100, r.weight * 100)}%"></i></div></div>`).join('');
