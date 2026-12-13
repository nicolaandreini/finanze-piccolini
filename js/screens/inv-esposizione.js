// Linguetta Esposizione: quanto il portafoglio è omogeneo rispetto al mercato mondiale (MSCI ACWI) e cosa fare. Solo acquisti.
import { esc, sheet, toast, today, dateIt, $ } from '../ui.js';
import * as I from '../invest.js';
import { ACWI } from '../acwi.js';
import { title, help, bars, pct1, showHelp } from './inv-common.js';

const LABEL = { aziende: 'Singole aziende', paesi: 'Paesi', settori: 'Settori', valute: 'Valute', sovrapposizioni: 'Sovrapposizioni', briciole: 'Briciole' };
const SECTION = { aziende: 'esp-titoli', paesi: 'esp-paesi', settori: 'esp-settori', valute: 'esp-valute', sovrapposizioni: 'esp-sovr' };
const DOT = { ok: 'tutto bene', warn: 'attenzione', bad: 'squilibrio' };
const pts = x => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x * 100).toFixed(1).replace('.', ',')}`;
const list = names => names.slice(0, 3).map(esc).join(', ') + (names.length > 3 ? '…' : '');

// null = le schede non hanno ancora paesi e titoli (versione vecchia): meglio nessuna diagnosi che una falsa.
export const diagnosis = ({ P, inst, inv }) => (P.some(p => inst[p.isin]?.countries) ? I.diagnose({ positions: P, inst, bench: ACWI, diag: inv.diag }) : null);
export const NO_DATA = 'Le schede dei titoli non hanno ancora paesi, settori e titoli contenuti: carica tools/instruments.json da Impostazioni → Ripristina backup (le spese non vengono toccate).';
const benchCcy = () => Object.fromEntries(I.toCurrency(Object.entries(ACWI.regions).map(([name, weight]) => ({ name, weight }))).map(x => [x.name, x.weight]));

function phrase(c, nameOf) {
  const w = c.worst;
  if (c.key === 'aziende') return w ? `${esc(w.name)} ${pct1(w.weight)}${w.via.length > 1 ? ` (in ${w.via.length} titoli)` : ''}` : 'nessun titolo noto';
  if (c.key === 'sovrapposizioni') return w ? `${esc(nameOf(w.a))} e ${esc(nameOf(w.b))}: ${w.partial ? 'almeno ' : ''}${pct1(w.overlap)}` : 'nessuna';
  if (c.key === 'briciole') return `${w.count} ${w.count === 1 ? 'posizione' : 'posizioni'} sotto l'1%`;
  return w ? `${esc(w.name)} ${pct1(w.mine)} · mercato ${pct1(w.bench)}` : 'nessuna azione';
}

// Le posizioni che portano più peso in `name` (paese o settore).
const culprits = (P, inst, key, name, nameOf) => P.map(p => ({ isin: p.isin, c: p.valueCents * (inst[p.isin]?.[key]?.[name] || 0) }))
  .filter(x => x.c > 0).sort((a, b) => b.c - a.c).map(x => nameOf(x.isin));

function todo(ctx, checks) {
  const { P, inst, inv, targets, unit, nameOf } = ctx;
  const out = [];
  for (const c of checks.filter(x => x.level !== 'ok')) {
    const w = c.worst;
    if (c.key === 'aziende') out.push(`${esc(w.name)} pesa ${pct1(w.weight)} del portafoglio, entra da: ${list(w.via.map(nameOf))}; non aggiungere a questi.`);
    if (c.key === 'paesi' || c.key === 'settori') {
      const what = c.key === 'paesi' ? 'countries' : 'sectors';
      out.push(w.diff > 0 ? `${esc(w.name)} ${pts(w.diff).slice(1)} punti sopra il mercato. Ce lo portano soprattutto: ${list(culprits(P, inst, what, w.name, nameOf))}; non aggiungere a questi.`
        : `${esc(w.name)} ${pts(-w.diff).slice(1)} punti sotto il mercato: lo fa risalire il versamento qui sotto.`);
    }
    if (c.key === 'valute') out.push(`Valuta ${esc(w.name)} ${pts(w.diff)} punti rispetto al mercato: segue i paesi, si corregge con loro.`);
    if (c.key === 'sovrapposizioni') out.push(`${esc(nameOf(w.a))} e ${esc(nameOf(w.b))} hanno in comune ${w.partial ? 'almeno ' : ''}${pct1(w.overlap)}: per i nuovi acquisti tienine uno solo.`);
    if (c.key === 'briciole') out.push(`${w.count} posizioni sotto l'1% (${list(w.isins.map(nameOf))}): non aprirne altre; falle crescere o lasciale stare.`);
  }
  const best = I.bestContribution({ positions: P, inst, bench: ACWI, targets, amountCents: inv.monthlyCents })[0];
  if (best && checks.some(c => ['paesi', 'settori', 'valute'].includes(c.key) && c.level !== 'ok')) {
    const rib = I.suggest(inv.monthlyCents, P, inst, targets, unit).orders[0]?.isin;
    out.push(`<b>Versamento che riequilibra di più: ${esc(nameOf(best.isin))}.</b> ${!rib || rib === best.isin ? 'È anche quello che suggerisce Ribilancia.'
      : `Ribilancia suggerisce ${esc(nameOf(rib))} per rispettare le tue percentuali: le due cose non coincidono, scegli tu.`}`);
  }
  return out.length ? out : ['Tutto in ordine: continua coi versamenti di Ribilancia.'];
}

// Barre che partono dal centro: a destra sopra il mercato, a sinistra sotto.
function dbars(devs) {
  const max = Math.max(0.01, ...devs.map(d => Math.abs(d.diff)));
  return devs.map(d => {
    const w = (Math.abs(d.diff) / max) * 50;
    return `<div><div class="row between"><span>${esc(d.name)}</span><b class="${d.diff > 0 ? 'out' : ''}">${pts(d.diff)}</b></div>
      <div class="dbar"><i style="left:${d.diff > 0 ? 50 : 50 - w}%;width:${w}%" class="${d.diff > 0 ? 'up' : ''}"></i></div>
      <div class="muted small">tu ${pct1(d.mine)} · mercato ${pct1(d.bench)}</div></div>`;
  }).join('');
}

export function html(ctx) {
  const { P, inst, nameOf } = ctx;
  const checks = diagnosis(ctx);
  if (!checks) return `${title('Diagnosi', 'diagnosi')}<div class="card"><p>${NO_DATA}</p></div>`;
  const firms = I.firmLookThrough(P, inst), top = firms.rows.slice(0, 15), fmax = top[0]?.weight || 1;
  const ov = I.etfOverlaps(P, inst).slice(0, 8), sri = I.weightedSri(P, inst);
  const dates = P.map(p => inst[p.isin]?.asOf).filter(Boolean).sort(), oldest = dates[0];
  const old = oldest && (Date.parse(today()) - Date.parse(oldest)) / 864e5 > 365;
  const approx = P.filter(p => inst[p.isin]?.src).map(p => `${esc(nameOf(p.isin))}: ${esc(inst[p.isin].src)}`);
  const dev = key => I.deviations(I.equityMix(P, inst, key), ACWI[key]).slice(0, 10);
  return `
    ${title('Diagnosi', 'diagnosi', '<a data-soglie>Soglie</a>')}
    <div class="card list">${checks.map(c => `<a class="item" ${SECTION[c.key] ? `data-goto="${SECTION[c.key]}"` : ''}>
      <span class="dot ${c.level}" role="img" aria-label="${DOT[c.level]}"></span>
      <span class="grow"><div>${LABEL[c.key]}</div><div class="muted">${phrase(c, nameOf)}</div></span></a>`).join('')}</div>

    ${title('Cosa fare', 'cosa-fare', '<span class="muted">solo acquisti</span>')}
    <div class="card list">${todo(ctx, checks).map(t => `<p style="margin:0">${t}</p>`).join('')}</div>

    <div id="esp-titoli">${title('I tuoi primi 15 titoli', 'titoli', '<span class="muted">sommando tutto</span>')}</div>
    <div class="card list">${top.map(r => `<div><div class="row between"><span>${esc(r.name)}</span><b>${pct1(r.weight)}</b></div>
      <div class="bar"><i style="width:${(r.weight / fmax) * 100}%"></i></div>
      <div class="muted small ellipsis">dentro: ${list(r.via.map(nameOf))}</div></div>`).join('') || '<p class="muted">Le schede non hanno ancora i titoli contenuti.</p>'}
      <p class="muted small" style="margin:0">Titoli noti: ${pct1(firms.covered)} del portafoglio. Il resto sono titoli piccoli fuori dagli elenchi, oro e obbligazioni.</p></div>

    <div id="esp-settori">${title('Settori: tu contro il mercato', 'settori', '<span class="muted">solo azioni</span>')}</div>
    <div class="card list">${dbars(dev('sectors'))}</div>
    <div id="esp-paesi">${title('Paesi: tu contro il mercato', 'paesi', '<span class="muted">solo azioni</span>')}</div>
    <div class="card list">${dbars(dev('countries'))}</div>
    <div id="esp-valute">${title('Valute', 'valute', '<span class="muted">stima, solo azioni</span>')}</div>
    <div class="card list">${dbars(I.deviations(I.toCurrency(I.equityMix(P, inst, 'regions')), benchCcy()))}</div>

    <div id="esp-sovr">${title('Sovrapposizioni tra ETF', 'sovrapposizioni')}</div>
    <div class="card list">${ov.map(o => `<div class="row between"><span class="grow">${esc(nameOf(o.a))}<br><span class="muted">e ${esc(nameOf(o.b))}</span></span>
      <b>${o.partial ? '≥ ' : ''}${pct1(o.overlap)}</b></div>`).join('') || '<p class="muted">Nessuna sovrapposizione tra ETF su indici diversi.</p>'}</div>

    ${title('Rischio dai KID', 'rischio-kid', sri.avg ? `<span class="muted">media ${sri.avg.toFixed(1).replace('.', ',')} su 7</span>` : '')}
    <div class="card list">${bars([...Object.entries(sri.dist).map(([k, weight]) => ({ name: `Livello ${k}`, weight })),
      ...(sri.unknownWeight > 0.0005 ? [{ name: 'Non noto (azioni o KID non letto)', weight: sri.unknownWeight }] : [])])}</div>

    <p class="muted small" style="margin:10px 4px">Mercato: MSCI ACWI al ${dateIt(ACWI.asOf)}. ${oldest ? `Scheda più vecchia: ${dateIt(oldest)}.` : 'Le schede non hanno la data.'}
      ${old ? '<b class="out">Schede vecchie di oltre un anno: chiedi di aggiornarle.</b>' : ''}${approx.length ? `<br>Approssimati: ${approx.join('; ')}.` : ''}</p>`;
}

function editThresholds(ctx) {
  const { firm, dev } = ctx.inv.diag;
  const s = sheet(`<h1>Soglie della diagnosi ${help('diagnosi')}</h1>
    <p class="muted">Giallo e rosso: quanto può pesare una singola azienda e quanto può scostarsi dal mercato un paese, un settore o una valuta.</p>
    <label>Azienda: giallo sopra (%)<input data-v="0" inputmode="numeric" value="${firm[0]}"></label>
    <label>Azienda: rosso sopra (%)<input data-v="1" inputmode="numeric" value="${firm[1]}"></label>
    <label>Scarto dal mercato: giallo sopra (punti)<input data-v="2" inputmode="numeric" value="${dev[0]}"></label>
    <label>Scarto dal mercato: rosso sopra (punti)<input data-v="3" inputmode="numeric" value="${dev[1]}"></label>
    <button class="primary">Salva</button>`);
  s.el.addEventListener('click', showHelp);
  $('.primary', s.el).onclick = () => {
    const v = [0, 1, 2, 3].map(k => Number($(`[data-v="${k}"]`, s.el).value));
    if (v.some(x => !Number.isInteger(x) || x < 1 || x > 50)) return toast('Numeri interi da 1 a 50');
    if (v[0] >= v[1] || v[2] >= v[3]) return toast('Il rosso deve essere più alto del giallo');
    ctx.saveInvest({ diag: { firm: [v[0], v[1]], dev: [v[2], v[3]] } });
    s.close();
  };
}

export function bind(el, ctx) {
  el.addEventListener('click', e => {
    if (e.target.closest('[data-soglie]')) return editThresholds(ctx);
    const g = e.target.closest('[data-goto]');
    if (g) document.getElementById(g.dataset.goto)?.scrollIntoView({ behavior: 'smooth' });
  });
}
