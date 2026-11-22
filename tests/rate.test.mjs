import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRate } from '../js/rate.js';

const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const ok = async () => ({ ok: true, json: async () => ({ date: '2026-11-20', rates: { EUR: 1.1942 } }) });
const fail = async () => { throw new Error('offline'); };

test('online: cambio del giorno, salvato', async () => {
  const s = storage();
  assert.deepEqual(await getRate({ fetchFn: ok, storage: s }), { rate: 1.1942, date: '2026-11-20', stale: false });
  assert.deepEqual(await getRate({ fetchFn: fail, storage: s }), { rate: 1.1942, date: '2026-11-20', stale: true });
});

test('offline senza cambio salvato: nessun cambio', async () => {
  assert.deepEqual(await getRate({ fetchFn: fail, storage: storage() }), { rate: null, date: null, stale: true });
});
