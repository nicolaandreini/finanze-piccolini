import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/stats.js';

const cats = [
  { name: 'Vitto', type: 'out', subs: ['Ristoranti'] },
  { name: 'Magic', type: 'both', subs: [] },
  { name: 'Straordinarie', type: 'out', subs: ['Visto/IHS'], extraordinary: true },
  { name: 'Entrate', type: 'in', subs: ['Stipendio'] },
];
const extra = S.extraCats(cats);
let n = 0;
const t = (date, cat, cents, type = 'out', more = {}) =>
  ({ id: 't' + n++, date, type, cents, cat, sub: '', desc: '', deleted: false, ...more });

const txs = [
  t('2025-12-05', 'Vitto', 10000),
  ...['04', '05', '06', '07', '08', '09'].map(m => t(`2026-${m}-10`, 'Vitto', 10000)),
  t('2026-09-20', 'Vitto', 99999, 'out', { deleted: true }),
  t('2026-10-03', 'Vitto', 14000, 'out', { desc: 'sushi', sub: 'Ristoranti' }),
  t('2026-10-09', 'Straordinarie', 700000),
  t('2026-10-01', 'Entrate', 500000, 'in'),
  t('2026-06-12', 'Magic', 2700),
  t('2026-10-01', 'Magic', 1800),
  t('2026-06-12', 'Magic', 35700, 'in'),
];

test('i movimenti cancellati non contano', () => {
  assert.equal(S.live(txs).length, txs.length - 1);
  assert.deepEqual(S.totals(txs), { in: 535700, out: 10000 * 7 + 14000 + 700000 + 4500, net: 535700 - 788500 });
});

test('savingsRate', () => {
  assert.equal(S.savingsRate({ in: 0, out: 500 }), null);
  assert.equal(S.savingsRate({ in: 1000, out: 250 }), 0.75);
});

test('addMonths attraversa gli anni', () => {
  assert.equal(S.addMonths('2026-01', -1), '2025-12');
  assert.equal(S.addMonths('2025-12', 1), '2026-01');
  assert.equal(S.addMonths('2026-11', -12), '2025-11');
});

test('inRange inclusivo', () => {
  assert.equal(S.inRange(txs, '2026-10-01', '2026-10-03').length, 3);
});

test('byCategory ordina per importo', () => {
  const r = S.byCategory(S.inRange(txs, '2026-10-01', '2026-10-31'), 'out');
  assert.deepEqual(r.map(x => x.cat), ['Straordinarie', 'Vitto', 'Magic']);
  assert.deepEqual(r[1].subs, [{ sub: 'Ristoranti', cents: 14000 }]);
});

test('monthlySeries include i mesi vuoti', () => {
  const r = S.monthlySeries(txs, '2026-09', '2026-11');
  assert.deepEqual(r.map(x => x.month), ['2026-09', '2026-10', '2026-11']);
  assert.deepEqual(r[2], { month: '2026-11', in: 0, out: 0, net: 0 });
});

test('categoryAverages: 6 mesi, straordinarie escluse', () => {
  assert.equal(S.categoryAverages(txs, '2026-10', extra).Vitto, 10000);
  assert.equal('Straordinarie' in S.categoryAverages(txs, '2026-11', extra), false);
});

test('categoryAverages: finestra tagliata al primo mese con dati, mesi a zero contano', () => {
  // finestra ott25..mar26 → solo dic25..mar26 (4 mesi), Vitto solo a dicembre
  assert.equal(S.categoryAverages(txs, '2026-04', extra).Vitto, 2500);
  assert.deepEqual(S.categoryAverages(txs, '2025-12', extra), {});
  assert.deepEqual(S.categoryAverages([], '2026-01', extra), {});
});

test('deviations: soglia 20% e 30 €', () => {
  const r = S.deviations(txs, '2026-10', extra);
  assert.deepEqual(r.map(x => [x.cat, x.diff]), [['Vitto', 4000]]);
  assert.equal(r[0].pct, 0.4);
  const small = [t('2026-01-05', 'Vitto', 1000), t('2026-02-05', 'Vitto', 1200)];
  assert.deepEqual(S.deviations(small, '2026-02', extra), []);
});

test('deviations: segnala anche una categoria senza spese questo mese', () => {
  const r = S.deviations(txs, '2026-11', extra).find(x => x.cat === 'Vitto');
  assert.ok(r && r.cents === 0 && r.diff < 0);
});

test('budgetStatus livelli', () => {
  const b = [t('2026-03-01', 'Vitto', 7900), t('2026-03-01', 'Magic', 8000), t('2026-03-01', 'Entrate', 10001)];
  b[2].type = 'out';
  const r = S.budgetStatus(b, '2026-03', { Vitto: 10000, Magic: 10000, Entrate: 10000, Straordinarie: 1 }, extra);
  assert.deepEqual(r.map(x => [x.cat, x.level]), [['Vitto', 'ok'], ['Magic', 'warn'], ['Entrate', 'over']]);
});

test('magicNet e cumulativo', () => {
  assert.deepEqual(S.magicNet(txs), { spent: 4500, earned: 35700, net: 31200 });
  assert.deepEqual(S.cumulativeNet(txs), [{ month: '2026-06', net: 33000 }, { month: '2026-10', net: 31200 }]);
});

test('avgMonthlySaving include tutto', () => {
  // apr..set: 6×(-10000) - 2700 + 35700 = -27000 → -4500
  assert.equal(S.avgMonthlySaving(txs, '2026-10'), -4500);
  assert.equal(S.avgMonthlySaving([], '2026-10'), 0);
});

test('goalEta', () => {
  const g = { targetCents: 1000000, savedCents: 400000 };
  assert.equal(S.goalEta(g, 200000, '2026-11'), '2027-02');
  assert.equal(S.goalEta(g, 0, '2026-11'), null);
  assert.equal(S.goalEta({ targetCents: 10, savedCents: 10 }, 0, '2026-11'), '2026-11');
});

test('dueRecurring', () => {
  const rec = [
    { id: 'r1', day: 17, active: true }, { id: 'r2', day: 17, active: true },
    { id: 'r3', day: 20, active: true }, { id: 'r4', day: 1, active: false },
  ];
  const logged = [t('2026-11-02', 'Vitto', 100, 'out', { recurringId: 'r2' }), t('2026-10-17', 'Vitto', 100, 'out', { recurringId: 'r1' })];
  assert.deepEqual(S.dueRecurring(rec, logged, '2026-11-17').map(r => r.id), ['r1']);
});

test('search', () => {
  assert.deepEqual(S.search(txs, { text: 'SUSHI' }).map(x => x.desc), ['sushi']);
  assert.equal(S.search(txs, { cat: 'Magic', min: 2000 }).length, 2);
  const r = S.search(txs, { from: '2026-10-01', to: '2026-10-31' });
  assert.equal(r[0].date, '2026-10-09');
});

test('monthSummary', () => {
  const s = S.monthSummary(txs, '2026-10', cats);
  assert.equal(s.out, 14000 + 700000 + 1800);
  assert.equal(s.in, 500000);
  assert.deepEqual(s.topGrowth.map(x => x.cat), ['Vitto']);
  assert.deepEqual(s.magic, { spent: 1800, earned: 0, net: -1800 });
  assert.equal(s.extraordinary.length, 1);
});

test('patrimonio', () => {
  const snaps = [
    { id: '2026-11', balances: { a: 100000, b: 50000 } },
    { id: '2025-10', balances: {}, legacy: { Nino: 120000, Marti: 20000 } },
    { id: '2026-10', balances: { a: 90000, b: 50000 } },
  ];
  assert.equal(S.snapshotTotal(snaps[1]), 140000);
  const series = S.wealthSeries(snaps);
  assert.deepEqual(series.map(x => x.month), ['2025-10', '2026-10', '2026-11']);
  assert.deepEqual(S.wealthDelta(series, '2026-11'), { vsPrevMonth: 10000, prevMonth: '2026-10', vsPrevYear: 10000, prevYear: '2025-10' });
  assert.deepEqual(S.wealthDelta(series, '2025-10'), { vsPrevMonth: null, prevMonth: null, vsPrevYear: null, prevYear: null });
  // senza fotografie intermedie il confronto dice con quale mese è fatto
  const gap = S.wealthSeries([snaps[0], snaps[1]]);
  assert.deepEqual(S.wealthDelta(gap, '2026-11'), { vsPrevMonth: 10000, prevMonth: '2025-10', vsPrevYear: 10000, prevYear: '2025-10' });
});
