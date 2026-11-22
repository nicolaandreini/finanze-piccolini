// Pezzi di interfaccia condivisi tra le schermate.
import { catOf } from '../db.js';
import { formatEuro } from '../money.js';
import { esc, dateIt } from '../ui.js';

export const icon = cat => catOf(cat)?.icon || '•';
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
