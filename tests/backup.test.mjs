import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toBackup, validateBackup } from '../js/backup.js';
import { newState, merge } from '../js/store.js';

const state = newState();
merge(state, 'tx', [
  { id: 'a', date: '2026-10-01', type: 'out', cents: 1250, cat: 'Vitto', sub: '', desc: 'x', updatedAt: 1, deleted: false },
  { id: 'b', date: '2026-10-02', type: 'out', cents: 99, cat: 'Vitto', sub: '', desc: 'y', updatedAt: 1, deleted: true },
]);
merge(state, 'config', [{ id: 'main', categories: [], budgets: {}, updatedAt: 1 }]);

test('il backup contiene solo i dati vivi ed è valido', () => {
  const b = toBackup(state);
  assert.equal(b.version, 1);
  assert.deepEqual(b.tx.map(t => t.id), ['a']);
  assert.deepEqual(validateBackup(b), []);
});

test('validateBackup trova gli errori', () => {
  const b = toBackup(state);
  assert.equal(validateBackup({ ...b, tx: [{ ...b.tx[0], cents: 12.5 }] }).length, 1);
  assert.match(validateBackup({ ...b, tx: [{ ...b.tx[0], cents: 12.5 }] })[0], /cents/);
  assert.equal(validateBackup({ ...b, version: 2 }).length, 1);
  assert.equal(validateBackup({ ...b, tx: [{ ...b.tx[0], date: '25/07/2026' }] }).length, 1);
  assert.equal(validateBackup({ version: 1 }).length > 0, true);
  assert.equal(validateBackup(null).length, 1);
});

test('i backup senza le collezioni nuove restano validi', () => {
  const { holdings, instruments, ...old } = toBackup(state);
  assert.deepEqual(validateBackup(old), []);
  assert.equal(validateBackup({ ...old, holdings: 'x' }).length, 1);
});
