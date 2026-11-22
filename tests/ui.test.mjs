import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc } from '../js/ui.js';

test('esc: il testo inserito non diventa HTML', () => {
  assert.equal(esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  assert.equal(esc('a & "b"'), 'a &amp; &quot;b&quot;');
  assert.equal(esc(undefined), '');
});
