// Linguetta Ribilancia: versamento suggerito, allocazione, avvisi.
import { esc, sheet, toast, pct, $ } from '../ui.js';
import { formatEuro, parseAmount } from '../money.js';
import * as I from '../invest.js';
import { title, fmtNum } from './inv-common.js';

function editTargets(ctx) {
  const { inv, inst, P } = ctx;
  const opts = cls => P.filter(p => I.clsOf(p, inst) === cls);
  const veh = I.vehicles(inv.targets, inst);
  const s = sheet(`<h1>Obiettivo</h1><p class="muted">Percentuali del portafoglio titoli (liquidità esclusa). Totale 100.</p>
    <label>Versamento abituale €<input data-monthly inputmode="decimal" value="${fmtNum(inv.monthlyCents)}"></label>
    ${veh.map((t, k) => `<div class="card"><b>${esc(t.cls)}</b>
      <label>Percentuale<input data-pct="${k}" inputmode="numeric" value="${t.pct}"></label>
      <label>Si compra con<select data-isin="${k}"><option value="">— non si compra (tetto) —</option>
        ${opts(t.cls).map(p => `<option value="${esc(p.isin)}" ${p.isin === t.isin ? 'selected' : ''}>${esc(inst[p.isin]?.name || p.name)}</option>`).join('')}</select></label></div>`).join('')}
    <button class="primary">Salva</button>`);
  $('.primary', s.el).onclick = () => {
    const targets = inv.targets.map((t, k) => ({ ...t, pct: Number($(`[data-pct="${k}"]`, s.el).value), isin: $(`[data-isin="${k}"]`, s.el).value }));
    const sum = targets.reduce((a, t) => a + t.pct, 0), monthlyCents = parseAmount($('[data-monthly]', s.el).value);
    if (targets.some(t => !Number.isFinite(t.pct) || t.pct < 0) || sum !== 100) return toast(`Le percentuali sommano a ${sum}, devono fare 100`);
    if (!monthlyCents) return toast('Versamento non valido');
    // "non si compra" va salvato esplicitamente, altrimenti vehicles() ripesca l'ETF segnato nella scheda
    ctx.saveInvest({ targets: targets.map(t => ({ ...t, isin: t.isin || '-' })), monthlyCents });
    s.close();
  };
}

export function html({ P, inst, inv, classes, tgt }) {
  const band = 0.05;
  const over = c => tgt[c.cls] != null && c.weight > tgt[c.cls] + band;
  const unknown = P.filter(p => I.clsOf(p, inst) === 'Da classificare');
  const dup = I.overlaps(P.map(p => ({ ...p, name: inst[p.isin]?.name || p.name })), inst);
  const warnings = [
    ...unknown.map(p => `${esc(p.name)}: senza scheda, tocca il titolo in Panoramica per scegliere la classe`),
    ...dup.map(d => `${d.names.length} ETF replicano ${esc(d.index)} (${d.names.map(esc).join(', ')}): versa solo su uno`),
    ...classes.filter(over).map(c => `${c.cls} al ${pct(c.weight)}, obiettivo ${pct(tgt[c.cls])}: i versamenti lo diluiscono`),
  ];
  return `
    ${title('Versamento', 'versamento', '<a data-targets>Obiettivo ›</a>')}
    <div class="card"><label>Quanto investi ora €<input data-amount inputmode="decimal" value="${fmtNum(inv.monthlyCents)}"></label><div data-orders class="list"></div>
      <p class="muted" style="margin:8px 0 0">Riempie le classi più sotto obiettivo, al massimo 2 ordini, quote intere. Calcolo meccanico, non un consiglio.</p></div>

    ${title('Allocazione', 'allocazione', '<span class="muted">oggi / obiettivo</span>')}
    <div class="card list">${classes.filter(c => c.cents || tgt[c.cls]).map(c => `<div>
      <div class="row between"><span>${esc(c.cls)}</span><span><b>${pct(c.weight)}</b> <span class="muted">/ ${tgt[c.cls] != null ? pct(tgt[c.cls]) : '—'}</span></span></div>
      <div class="bar ${over(c) ? 'warn' : ''}"><i style="width:${Math.min(100, c.weight * 100)}%"></i></div></div>`).join('')}</div>

    ${warnings.length ? `<div class="section-title"><h2>Da sapere</h2></div><div class="card list">${warnings.map(w => `<div class="muted">${w}</div>`).join('')}</div>` : ''}`;
}

export function bind(el, ctx) {
  const { P, inst, targets, unit, nameOf } = ctx;
  const showOrders = () => {
    const amount = parseAmount($('[data-amount]', el).value);
    const box = $('[data-orders]', el);
    if (!amount) { box.innerHTML = '<p class="muted">Scrivi un importo.</p>'; return; }
    const s = I.suggest(amount, P, inst, targets, unit);
    box.innerHTML = s.orders.length ? s.orders.map(o => `<div class="row between"><span class="grow"><b>${esc(nameOf(o.isin))}</b>
        <div class="muted">${esc(o.cls)} · ${o.qty} quote × ${formatEuro(unit[o.isin])}</div></span><b>${formatEuro(o.cents)}</b></div>`).join('')
      + `<div class="muted">Resto: ${formatEuro(s.restCents)} (prezzi indicativi, commissioni escluse)</div>`
      : '<p class="muted">Nessun ETF da comprare: indica nell\'obiettivo con cosa comprare ogni classe.</p>';
  };
  showOrders();
  $('[data-amount]', el).addEventListener('input', showOrders);
  el.addEventListener('click', e => { if (e.target.closest('[data-targets]')) editTargets(ctx); });
}
