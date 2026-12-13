// Linguetta Futuro: proiezione regolabile, scenari Monte Carlo, obiettivo in €.
import { chart, css, $ } from '../ui.js';
import { parseAmount } from '../money.js';
import * as I from '../invest.js';
import { title, help, fmtNum, euro0, pct1 } from './inv-common.js';

const FALLBACK_VOL = 0.15;
const RANGES = [ // [campo, etichetta, min, max, passo, in percentuale]
  ['years', 'Anni', 1, 40, 1, false],
  ['rate', 'Rendimento annuo lordo', 0, 12, 0.5, true],
  ['raisePct', 'Aumento del versamento ogni anno', 0, 10, 0.5, true],
  ['inflation', 'Inflazione', 0, 5, 0.25, true],
];
const SWITCHES = [['tax', 'Togli le tasse (26%)'], ['ter', 'Togli i costi (TER)'], ['real', 'In euro di oggi']];

// Impostazioni lette dal modulo (se presente) o da quelle salvate.
function read(el, proj, inv) {
  const f = el && $('[data-proj]', el);
  if (!f) return { ...proj, monthlyCents: proj.monthlyCents ?? inv.monthlyCents };
  const v = { ...proj };
  for (const [k, , , , , isPct] of RANGES) v[k] = Number($(`[data-r="${k}"]`, f).value) / (isPct ? 100 : 1);
  for (const [k] of SWITCHES) v[k] = $(`[data-s="${k}"]`, f).checked;
  const m = $('[data-monthly]', f).value.trim(), g = $('[data-goal]', f).value.trim();
  v.monthlyCents = m === '' || /^0*([.,]0*)?$/.test(m) ? 0 : parseAmount(m) ?? 0;
  v.goalCents = g ? parseAmount(g) ?? 0 : 0;
  return v;
}

function compute(v, { tot, cost, P, inst, stats }) {
  const o = { startCents: tot, basisCents: cost, monthlyCents: v.monthlyCents, years: v.years, rate: v.rate, raisePct: v.raisePct,
    inflation: v.inflation, ter: v.ter ? I.weightedTer(P, inst).ter : 0, tax: v.tax, real: v.real };
  const vol = stats?.vol ?? FALLBACK_VOL;
  return { path: I.projectPath(o), mc: I.monteCarlo({ ...o, vol, goalCents: v.goalCents }), vol, volKnown: !!stats };
}

function numbers(v, { path, mc, vol, volKnown }) {
  const end = path.at(-1), e = mc.at(-1), y0 = Number(new Date().getFullYear());
  const hit = v.goalCents ? mc.find(r => r.p50 >= v.goalCents) : null;
  return `
    <div class="kpis">
      <div><span class="muted">Tra ${v.years} ${v.years === 1 ? 'anno' : 'anni'} (${y0 + v.years})</span><b>${euro0(end.valueCents)}</b></div>
      <div><span class="muted">Versato in tutto</span><b>${euro0(end.paidCents)}</b></div>
      <div><span class="muted">Guadagno</span><b class="${end.valueCents >= end.paidCents ? 'in' : 'out'}">${euro0(end.valueCents - end.paidCents)}</b></div></div>
    ${title('Scenari', 'scenari', `<span class="muted">1.000 futuri, volatilità ${pct1(vol)}</span>`)}
    <div class="card"><table><tr><th>Pessimista</th><th>Mediano</th><th>Ottimista</th></tr>
      <tr><td>${euro0(e.p10)}</td><td><b>${euro0(e.p50)}</b></td><td>${euro0(e.p90)}</td></tr></table>
      <p class="muted" style="margin:6px 0 0">1 futuro su 10 finisce sotto il pessimista, 1 su 10 sopra l'ottimista.${volKnown ? '' : ' Volatilità del portafoglio non disponibile (serve la rete): uso 15%.'}</p></div>
    ${v.goalCents ? `${title('Obiettivo', 'obiettivo', `<span class="muted">${euro0(v.goalCents)}</span>`)}
    <div class="kpis"><div><span class="muted">Scenario mediano lo raggiunge</span><b>${hit ? (hit.year ? `nel ${y0 + hit.year}` : 'già oggi') : `non entro ${v.years} anni`}</b></div>
      <div><span class="muted">Futuri che lo superano nel ${y0 + v.years}</span><b>${Math.round(e.above * 100)}%</b></div></div>` : ''}`;
}

function datasets(r) {
  const soft = css('--primary-soft') || 'rgba(0,0,0,.08)';
  return [
    { label: 'Pessimista', data: r.mc.map(x => x.p10 / 100), borderColor: 'transparent', pointRadius: 0 },
    { label: 'Ottimista', data: r.mc.map(x => x.p90 / 100), borderColor: 'transparent', backgroundColor: soft, fill: '-1', pointRadius: 0 },
    { label: 'Mediano', data: r.mc.map(x => x.p50 / 100), borderColor: css('--primary'), borderDash: [4, 3] },
    { label: 'Proiezione', data: r.path.map(x => x.valueCents / 100), borderColor: css('--primary') },
    { label: 'Versato', data: r.path.map(x => x.paidCents / 100), borderColor: css('--muted') },
  ];
}

export function html(ctx) {
  const v = read(null, ctx.inv.proj, ctx.inv), r = compute(v, ctx);
  return `
    ${title('Proiezione', 'proiezione', v.real ? '<span class="muted">euro di oggi</span>' : '')}
    <div class="card" data-proj>
      <label>Versamento al mese €<input data-monthly inputmode="decimal" value="${fmtNum(v.monthlyCents) || '0'}"></label>
      ${RANGES.map(([k, label, min, max, step, isPct]) => `<label>${label}: <b data-rv="${k}"></b>
        <input type="range" data-r="${k}" min="${min}" max="${max}" step="${step}" value="${isPct ? +(v[k] * 100).toFixed(2) : v[k]}"></label>`).join('')}
      ${SWITCHES.map(([k, label]) => `<label class="row" style="gap:8px"><input type="checkbox" data-s="${k}" ${v[k] ? 'checked' : ''}> ${label}</label>`).join('')}
      <label>Obiettivo € <span class="muted">(facoltativo)</span> ${help('obiettivo')}<input data-goal inputmode="decimal" value="${fmtNum(v.goalCents)}" placeholder="es. 300000"></label>
      <div class="chart-box" style="height:200px"><canvas data-proj-chart></canvas></div></div>
    <div data-proj-out>${numbers(v, r)}</div>`;
}

export function bind(el, ctx) {
  const { inv, saveInvest } = ctx;
  const labels = n => Array.from({ length: n + 1 }, (_, y) => `${new Date().getFullYear() + y}`);
  const showValues = v => {
    for (const [k, , , , , isPct] of RANGES) $(`[data-rv="${k}"]`, el).textContent = isPct ? pct1(v[k]) : `${v[k]}`;
  };
  let v = read(el, inv.proj, inv), r = compute(v, ctx);
  showValues(v);
  const c = chart($('[data-proj-chart]', el), {
    type: 'line',
    data: { labels: labels(v.years), datasets: datasets(r) },
    options: { plugins: { legend: { display: true, labels: { boxWidth: 12, filter: x => !['Pessimista', 'Ottimista'].includes(x.text) } } },
      interaction: { mode: 'index', intersect: false }, scales: { y: { ticks: { callback: x => `${Math.round(x / 1000)}k` } } } },
  });
  let queued = false;
  const update = () => {
    queued = false;
    v = read(el, inv.proj, inv); r = compute(v, ctx);
    showValues(v);
    $('[data-proj-out]', el).innerHTML = numbers(v, r);
    if (c) { c.data.labels = labels(v.years); c.data.datasets = datasets(r); c.update('none'); }
  };
  const form = $('[data-proj]', el);
  form.addEventListener('input', () => { if (!queued) { queued = true; requestAnimationFrame(update); } });
  form.addEventListener('change', () => {
    const { monthlyCents, years, rate, raisePct, inflation, tax, ter, real, goalCents } = read(el, inv.proj, inv);
    saveInvest({ proj: { monthlyCents, years, rate, raisePct, inflation, tax, ter, real, goalCents } });
  });
}
