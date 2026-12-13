import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const tracked = execSync('git ls-files', { encoding: 'utf8' }).trim().split('\n');

test('il repo pubblico non contiene dati personali', () => {
  const bad = tracked.filter(f => /\.(ods|xlsx)$|\.wrangler\/|Zone\.Identifier|^docs\/|^tools\/|import\.json|demo-data\.json/.test(f));
  assert.deepEqual(bad, []);
  for (const f of tracked.filter(f => /\.(js|mjs|md|html|py|json)$/.test(f) && f !== 'tests/privacy.test.mjs')) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), /maurizio|unifi|13933700|139\.337|109\.201/i, f);
  }
});

test('ogni modulo dell\'app e Firebase sono nella cache offline', () => {
  const sw = readFileSync('sw.js', 'utf8');
  for (const f of tracked.filter(f => f.startsWith('js/'))) assert.ok(sw.includes(`'${f}'`), `manca ${f} in sw.js`);
  for (const m of ['firebase-app', 'firebase-auth', 'firebase-firestore'])
    assert.ok(sw.includes(`firebasejs/13.4.0/${m}.js`), `manca ${m} in sw.js`);
});
