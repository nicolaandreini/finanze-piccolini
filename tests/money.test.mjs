import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, formatEuro, gbpToEur } from '../js/money.js';

test('parseAmount: formati italiani e inglesi', () => {
  assert.equal(parseAmount('23,5'), 2350);
  assert.equal(parseAmount('1.234,56'), 123456);
  assert.equal(parseAmount('12.50'), 1250);
  assert.equal(parseAmount(' 7 '), 700);
  assert.equal(parseAmount('1,005'), 101);
});

test('parseAmount: rifiuta valori non validi', () => {
  assert.equal(parseAmount('0'), null);
  assert.equal(parseAmount('-3'), null);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount(''), null);
});

test('formatEuro', () => {
  assert.equal(formatEuro(123456), '1.234,56 €');
  assert.equal(formatEuro(-104700), '-1.047,00 €');
  assert.equal(formatEuro(5), '0,05 €');
});

test('gbpToEur arrotonda al centesimo', () => {
  assert.equal(gbpToEur(1000, 1.1942), 1194);
});
