// Utilità di interfaccia: escape, router, grafici, avvisi, pannelli.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

// Router a hash: #nome?param=valore
export const routes = {};
export const route = (name, fn) => { routes[name] = fn; };
export function current() {
  const [name, qs] = location.hash.slice(1).split('?');
  return { name: name || 'home', q: new URLSearchParams(qs) };
}
export const go = hash => { location.hash = hash; };
export function render() {
  const { name, q } = current();
  // I grafici della schermata precedente vanno distrutti: altrimenti restano in memoria e la app si blocca.
  for (const c of Object.values(globalThis.Chart?.instances || {})) c.destroy();
  const old = $('#main'), main = old.cloneNode(false); // elemento nuovo: niente listener accumulati
  old.replaceWith(main);
  (routes[name] || routes.home)(main, q);
  for (const a of $$('nav a')) a.classList.toggle('on', a.getAttribute('href') === '#' + name);
  window.scrollTo(0, 0);
}
// Ridisegna dopo una modifica (anche dall'altro telefono), ma non mentre si scrive.
let pending = false;
export function refresh() {
  if (pending) return;
  pending = true;
  setTimeout(() => { // raggruppa le modifiche che arrivano a raffica (sync, ripristino)
    pending = false;
    const busy = document.activeElement?.matches('input,select,textarea') || $('.sheet') || current().name === 'add';
    if (busy) return void setTimeout(refresh, 1500);
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }, 300);
}

export const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
export const euroTick = v => `${Math.round(v).toLocaleString('it-IT')} €`;

export function chart(canvas, config) {
  const C = globalThis.Chart;
  if (!C) return null; // libreria non ancora caricata (prima apertura offline)
  Object.assign(C.defaults, { color: css('--muted'), borderColor: css('--line'), maintainAspectRatio: false, animation: false });
  C.defaults.font.family = 'system-ui, -apple-system, sans-serif';
  C.defaults.plugins.tooltip.callbacks.label = c => ` ${c.dataset.label ? c.dataset.label + ': ' : ''}${euroTick(c.parsed.y)}`;
  Object.assign(C.defaults.elements.bar, { borderRadius: 4, maxBarThickness: 22, borderSkipped: 'start' });
  Object.assign(C.defaults.elements.line, { borderWidth: 2, tension: 0.25 });
  Object.assign(C.defaults.elements.point, { radius: 0, hoverRadius: 5, hitRadius: 12 });
  C.getChart(canvas)?.destroy();
  return new globalThis.Chart(canvas, config);
}

export function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

export function sheet(html) {
  const el = document.createElement('div');
  el.className = 'sheet';
  el.innerHTML = `<div class="sheet-body">${html}</div>`;
  const close = () => el.remove();
  el.addEventListener('click', e => { if (e.target === el) close(); });
  document.body.append(el);
  return { el, close };
}

export const today = () => new Date().toLocaleDateString('sv-SE');
export const thisMonth = () => today().slice(0, 7);
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
export const monthName = m => `${MESI[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
export const shortMonth = m => MESI[Number(m.slice(5, 7)) - 1].slice(0, 3);
export const dateIt = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
export const pct = x => (x == null ? '—' : `${Math.round(x * 100)}%`);
