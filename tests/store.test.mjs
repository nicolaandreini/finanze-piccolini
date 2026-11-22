import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newState, merge, lastSeen, syncFrom, values } from '../js/store.js';

test('merge: aggiorna per id', () => {
  const s = newState();
  merge(s, 'tx', [{ id: 'a', cents: 1, updatedAt: 1 }]);
  merge(s, 'tx', [{ id: 'a', cents: 2, updatedAt: 2 }, { id: 'b', cents: 3, updatedAt: 2 }]);
  assert.deepEqual(values(s, 'tx').map(x => x.cents), [2, 3]);
});

test('un documento cancellato sparisce da values ma resta nel registro', () => {
  const s = newState();
  merge(s, 'tx', [{ id: 'a', updatedAt: 1 }]);
  merge(s, 'tx', [{ id: 'a', deleted: true, updatedAt: 5 }]);
  assert.deepEqual(values(s, 'tx'), []);
  assert.equal(lastSeen(s.tx), 5);
});

test('lastSeen e syncFrom', () => {
  assert.equal(lastSeen(new Map()), 0);
  const m = new Map([['a', { updatedAt: 100_000_000 }]]);
  assert.equal(syncFrom(m), 13_600_000);
  assert.equal(syncFrom(new Map([['a', { updatedAt: 5 }]])), 0);
});
