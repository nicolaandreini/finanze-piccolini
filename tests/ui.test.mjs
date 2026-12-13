import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc } from '../js/ui.js';

test('esc: il testo inserito non diventa HTML', () => {
  assert.equal(esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  assert.equal(esc('a & "b"'), 'a &amp; &quot;b&quot;');
  assert.equal(esc(undefined), '');
});

test('Investimenti nella barra in basso e non più in Altro', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync('index.html', 'utf8'), /<nav>[\s\S]*href="#investimenti"[\s\S]*<\/nav>/);
  assert.doesNotMatch(readFileSync('js/app.js', 'utf8'), /\['investimenti'/);
});

test('ogni tasto ? ha la sua spiegazione', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const { HELP } = await import('../js/help-invest.js');
  const files = readdirSync('js/screens').filter(f => /^inv(-|estimenti)/.test(f));
  const used = new Set(files.flatMap(f => [...readFileSync(`js/screens/${f}`, 'utf8').matchAll(/(?:help\(|title\('[^']+',\s*)'([a-z-]+)'/g)].map(m => m[1])));
  assert.ok(used.size >= 20, `solo ${used.size} tasti ?`);
  for (const k of used) assert.ok(HELP[k]?.title && HELP[k]?.what && HELP[k]?.data, `manca la spiegazione di "${k}"`);
  for (const k of Object.keys(HELP)) assert.ok(used.has(k), `spiegazione "${k}" senza tasto ?`);
});

test('linguetta Esposizione dopo Panoramica, che non mostra più aree/settori/valute', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync('js/screens/investimenti.js', 'utf8'), /\['panoramica', 'Panoramica', panoramica\], \['esposizione', 'Esposizione', esposizione\]/);
  assert.doesNotMatch(readFileSync('js/screens/inv-panoramica.js', 'utf8'), /lookThrough|currencyExposure/);
  const { HELP } = await import('../js/help-invest.js');
  for (const k of ['diagnosi', 'cosa-fare', 'titoli', 'paesi', 'sovrapposizioni', 'rischio-kid']) assert.ok(HELP[k], k);
});
