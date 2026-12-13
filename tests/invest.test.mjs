import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../js/invest.js';

// Dati inventati: mai titoli o cifre reali in questo file (repo pubblico).
const H = ['Descrizione', 'ISIN', 'Quantità', 'Prezzo medio fiscale', 'Prezzo Mercato', 'Var % ', 'Data-Ora', 'Utile-Perdite', null, 'Controvalore di carico fiscale €', 'Controvalore €'];
const rows = [
  ['Investimenti', '', '', '', 'Totale Controvalore', '', '', '1 %', '10 €', '', '9.999,99 €'],
  H, ['', '', '', '', '', '', '', 'Var.%', 'Var.€', '', ''],
  ['AZIONE UNO', 'US0000000001', '10', '20,5 $', '30 $', '1 %', '01.01.2026', '10%', '50', '200', '250,50'],
  ['Totale Azioni', null, null, null, null, null, null, '', '50', null, '250,50'],
  H, ['', '', '', '', '', '', '', 'Var.%', 'Var.€', '', ''],
  ['ETF MONDO', 'IE0000000002', '2.600', '4,1 €', '5 €', '-', '01.01.2026', '', '', '10.660', '13.000'],
  ['ETF EMERGENTI', 'LU0000000003', '100', '10 €', '9 €', '-', '01.01.2026', '', '', '1.000', '900'],
  ['Totale ETF', null, null, null, null, null, null, '', '', null, '13.900'],
  H, ['ORO', 'DE0000000004', '10', '50 €', '40 €', '', '', '', '', '500', '400'],
  ['Totale ETC/ETN', null, null, null, null, null, null, '', '', null, '400'],
  ['Liquidità', '', '', '', '', '', '', '', '', 'Saldo totale', '1.234,56 €'],
];
const { positions: P, cashCents } = I.parseBankRows(rows);
const inst = {
  IE0000000002: { cls: 'Mondo', buy: true, index: 'MSCI World', ter: 0.002, regions: { USA: 0.7, Europa: 0.3 } },
  LU0000000003: { cls: 'Emergenti', buy: true, ter: 0.004 },
  DE0000000004: { cls: 'Oro', index: 'MSCI World' },
};

test('legge l\'export del deposito', () => {
  assert.equal(P.length, 4);
  assert.equal(cashCents, 123456);
  assert.deepEqual(P[0], { isin: 'US0000000001', name: 'AZIONE UNO', qty: 10, avgPrice: 20.5, price: 30, ccy: 'USD', costCents: 20000, valueCents: 25050, kind: 'azione' });
  assert.deepEqual(P.map(p => [p.kind, p.qty, p.valueCents]), [['azione', 10, 25050], ['etf', 2600, 1300000], ['etf', 100, 90000], ['etc', 10, 40000]]);
  assert.throws(() => I.parseBankRows([['niente']]), /Nessun titolo/);
  assert.equal(I.num('-4.605,39'), -4605.39);
  assert.equal(I.num('-'), null);
});

test('classi, look-through, costi, doppioni', () => {
  const c = Object.fromEntries(I.byClass(P, inst).map(x => [x.cls, x.cents]));
  assert.deepEqual(c, { Mondo: 1300000, Emergenti: 90000, Oro: 40000, Inflazione: 0, Satellite: 25050 });
  const r = Object.fromEntries(I.lookThrough(P, inst, 'regions').map(x => [x.name, x.weight]));
  assert.ok(Math.abs(r.USA - 910000 / 1455050) < 1e-9);
  assert.equal(I.byClass([{ isin: 'XX', kind: 'etf', valueCents: 1 }], {}).at(-1).cls, 'Da classificare');
  assert.equal(I.weightedTer(P, inst).unknown, 2);
  assert.equal(I.weightedTer(P, inst).annualCents, Math.round(1390000 * ((1300000 * 0.002 + 90000 * 0.004) / 1390000)));
  assert.deepEqual(I.overlaps(P, inst), [{ index: 'MSCI World', names: ['ETF MONDO', 'ORO'] }]);
});

test('suggerimento del versamento: quote intere, massimo 2 ordini, mai oltre la cifra', () => {
  const targets = I.vehicles([{ cls: 'Mondo', pct: 60, isin: '' }, { cls: 'Emergenti', pct: 30, isin: '' }, { cls: 'Satellite', pct: 10, isin: '' }], inst);
  assert.deepEqual(targets.map(t => t.isin), ['IE0000000002', 'LU0000000003', '']);
  const price = { IE0000000002: 500, LU0000000003: 900 };
  const s = I.suggest(100000, P, inst, targets, price);
  // Emergenti molto sotto obiettivo (90k su ~465k): prende quasi tutto
  assert.equal(s.orders.length <= 2, true);
  assert.equal(s.orders[0].isin, 'LU0000000003');
  const spent = s.orders.reduce((a, o) => a + o.cents, 0);
  assert.equal(spent + s.restCents, 100000);
  assert.ok(s.restCents >= 0 && s.restCents < 500);
  for (const o of s.orders) assert.equal(o.cents, o.qty * price[o.isin]);
  // nessun divario: si divide secondo le percentuali
  const z = I.suggest(1000, [], inst, targets, price);
  assert.equal(z.orders.reduce((a, o) => a + o.cents, 0) + z.restCents, 1000);
});

test('zainetto fiscale e proiezione', () => {
  assert.deepEqual(I.taxBuckets(P), { etfGain: 1300000 - 1066000 + 90000 - 100000, diversiGain: 5050, diversiLoss: -10000 });
  assert.equal(I.lossExpiry(2026), 2030);
  assert.equal(I.projection(0, 100000, 10, 0), 12000000);
  const p = I.projection(10000000, 100000, 10, 0.05);
  assert.ok(p > 10000000 * 1.6 && p < 10000000 * 1.65 + 100000 * 12 * 13);
});

test('serie storica del portafoglio e rischio', () => {
  const wk = 604800, mon = 4 * 86400; // un lunedì 00:00 UTC
  assert.equal(I.weekKey(mon - 3600), I.weekKey(mon + 5 * 3600)); // mezzanotte a Milano e mattina a New York: stessa settimana
  const eurusd = new Map([[I.weekKey(mon), 2], [I.weekKey(mon + wk), 2]]);
  const usd = I.toWeekly({ ccy: 'USD', t: [mon, mon + wk], c: [10, 20] }, eurusd);
  assert.deepEqual([...usd.values()], [5, 10]);
  const eur = I.toWeekly({ ccy: 'EUR', t: [mon - 3600, mon + wk - 3600, mon + 2 * wk], c: [1, 2, 4] });
  const ps = I.portfolioSeries([{ isin: 'A', valueCents: 1000 }, { isin: 'B', valueCents: 400 }, { isin: 'C', valueCents: 50 }], { A: usd, B: eur });
  assert.equal(ps.missing, 1);
  assert.deepEqual(ps.series.map(s => s.cents), [500 + 200 + 50, 1000 + 400 + 50]); // solo le settimane comuni; l'ultima = valore di oggi
  assert.equal(I.riskStats([1, 2]), null);
  const r = I.riskStats([100, 110, 99, 120, 60, 90, 100, 105, 103, 104, 106]);
  assert.ok(Math.abs(r.maxDd - -0.5) < 1e-12);
  assert.ok(r.vol > 0);
});

test('default annidati', () => {
  const v = I.withDefaults({ proj: { years: 20 }, monthlyCents: 5 });
  assert.equal(v.proj.years, 20); assert.equal(v.proj.rate, 0.06); assert.equal(v.bandPct, 5); assert.equal(v.monthlyCents, 5);
  assert.equal(I.withDefaults(undefined).feeCents, 500);
});

test('valute stimate dalle aree, la scheda prevale', () => {
  const ps = [{ isin: 'A', valueCents: 600 }, { isin: 'B', valueCents: 400 }];
  const r = Object.fromEntries(I.currencyExposure(ps, { A: { regions: { USA: 0.5, Europa: 0.5 } }, B: { regions: { Oro: 1 }, currencies: { Euro: 1 } } }).map(x => [x.name, x.weight]));
  assert.deepEqual(r, { Euro: 0.7, Dollaro: 0.3 });
  assert.equal(I.currencyExposure([{ isin: 'C', valueCents: 1 }], {})[0].name, 'Non nota');
});

test('piano di rientro: solo classi sopra obiettivo', () => {
  const classes = [{ cls: 'Satellite', cents: 2800, weight: 0.28 }, { cls: 'Mondo', cents: 7200, weight: 0.72 }];
  const r = I.catchUp(classes, { Satellite: 0.15, Mondo: 0.85 }, 10000, 100, 5);
  assert.deepEqual(r, [{ cls: 'Satellite', weight: 0.28, target: 0.15, toBand: 40, toTarget: 87 }]);
  assert.equal(I.catchUp(classes, { Satellite: 0.15 }, 10000, 0, 5)[0].toTarget, null);
  assert.equal(I.catchUp(classes, { Satellite: 0.25 }, 10000, 100, 5)[0].toBand, 0);
});

test('doppioni: veicolo e alternativa più economica', () => {
  const ps = [{ isin: 'A', valueCents: 1 }, { isin: 'B', valueCents: 1 }, { isin: 'S1', valueCents: 1 }, { isin: 'S2', valueCents: 1 }];
  const inst = { A: { cls: 'Mondo', ter: 0.002 }, B: { cls: 'Mondo', ter: 0.001 }, S1: { cls: 'Satellite' }, S2: { cls: 'Satellite' } };
  assert.deepEqual(I.doubles(ps, inst, [{ cls: 'Mondo', isin: 'A' }]), [{ cls: 'Mondo', keep: 'A', others: [{ isin: 'B', ter: 0.001 }], cheaper: 'B' }]);
});

test('conviene cambiare', () => {
  const base = { valueCents: 1000000, costCents: 1000000, feeCents: 0, rate: 0, years: 10 };
  const a = I.switchCompare({ ...base, ter: 0.01, altTer: 0 });
  assert.equal(a.taxNowCents, 0); assert.equal(a.breakEven, 1); assert.ok(a.diffCents > 0);
  assert.equal(I.switchCompare({ ...base, ter: 0.001, altTer: 0.002 }).breakEven, null);
  const loss = I.switchCompare({ ...base, valueCents: 800000, ter: 0.005, altTer: 0.001 });
  assert.equal(loss.taxNowCents, 0);
  const gain = I.switchCompare({ ...base, valueCents: 2000000, ter: 0.0059, altTer: 0.0012, rate: 0.06 });
  assert.equal(gain.taxNowCents, 260000);
  assert.ok(gain.breakEven === null || gain.breakEven > 1);
});

test('TER futuro: versamenti sui veicoli, classi senza veicolo escluse', () => {
  const ps = [{ isin: 'A', valueCents: 1200000 }];
  const inst = { A: { ter: 0.005 }, B: { ter: 0.001 } };
  const r = I.futureTer(ps, inst, [{ cls: 'Mondo', pct: 90, isin: 'B' }, { cls: 'Satellite', pct: 10, isin: '' }], 100000, 1);
  assert.equal(r[0].ter, 0.005);
  assert.ok(Math.abs(r[1].ter - (1200000 * 0.005 + 1200000 * 0.001) / 2400000) < 1e-12);
  assert.equal(I.futureTer([], {}, [], 0, 1)[1].ter, 0);
});
