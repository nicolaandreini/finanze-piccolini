// Linguetta Futuro: proiezione.
import { pct } from '../ui.js';
import { formatEuro } from '../money.js';
import * as I from '../invest.js';
import { title, euro0 } from './inv-common.js';

export function html({ tot, cost, inv }) {
  return `
    ${title('Proiezione', 'proiezione', `<span class="muted">${formatEuro(inv.monthlyCents)} al mese</span>`)}
    <div class="card"><table><tr><th>Rendimento annuo</th><th>10 anni</th><th>15 anni</th></tr>
      ${[0.03, 0.05, 0.07].map(r => `<tr><td>${pct(r)}</td><td>${euro0(I.projection(tot, inv.monthlyCents, 10, r))}</td><td>${euro0(I.projection(tot, inv.monthlyCents, 15, r))}</td></tr>`).join('')}</table>
      <p class="muted" style="margin:6px 0 0">Versato in tutto: ${euro0(cost + inv.monthlyCents * 120)} a 10 anni. Prima delle tasse, senza inflazione.</p></div>`;
}

export function bind() {}
