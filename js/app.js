import { initDb, onAuth, login } from './db.js';
import { route, render, refresh, toast, $ } from './ui.js';
import './screens/home.js';
import './screens/add.js';
import './screens/list.js';
import './screens/analisi.js';
import './screens/patrimonio.js';
import './screens/magic.js';
import './screens/straordinarie.js';
import './screens/riepilogo.js';
import './screens/obiettivi.js';
import './screens/ricorrenti.js';
import './screens/impostazioni.js';

route('altro', el => {
  const links = [
    ['patrimonio', '🏦', 'Patrimonio'], ['magic', '🃏', 'Magic'], ['straordinarie', '⚠️', 'Spese straordinarie'],
    ['riepilogo', '🗓️', 'Riepilogo del mese'], ['obiettivi', '🎯', 'Obiettivi di risparmio'],
    ['ricorrenti', '🔁', 'Spese ricorrenti'], ['impostazioni', '⚙️', 'Impostazioni'],
  ];
  el.innerHTML = `<h1>Altro</h1><div class="card list">${links.map(([h, i, t]) =>
    `<a class="item" href="#${h}"><span class="ico">${i}</span><span class="grow">${t}</span><span class="muted">›</span></a>`).join('')}</div>`;
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

await initDb({ onChange: refresh, onError: e => toast('Errore di sincronizzazione: ' + (e.code || e.message)) });
window.addEventListener('hashchange', render);

onAuth(user => {
  $('#login').hidden = !!user;
  $('#app').hidden = !user;
  if (user) render();
});

$('#login form').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, err = $('.err', f);
  try { await login(f.email.value.trim(), f.pw.value); }
  catch { err.hidden = false; err.textContent = 'Accesso non riuscito: controlla email e password.'; }
});
