import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(new URL('../public/' + path, import.meta.url), 'utf8');
const section = (html, id) => {
  const start = html.indexOf('<section id="' + id + '">');
  assert.notEqual(start, -1);
  return html.slice(start, html.indexOf('</section>', start));
};
test('Medicare negotiation is date-specific editorial context, never a copayment', () => {
  for (const path of ['index.html', 'medicare-glp1-bridge/index.html']) {
    const block = section(read(path), 'medicare-negotiated-prices-2027');
    assert.match(block, /effective January 1, 2027/);
    assert.match(block, /Ozempic, Rybelsus and Wegovy/);
    assert.match(block, /not a fixed\s+beneficiary copayment/);
    assert.match(block, /does not establish coverage/);
    assert.match(block, /Source checked: 2026-12-29/);
    assert.match(block, /fact-sheet-negotiated-prices-ipay-2027[.]pdf/);
    assert.doesNotMatch(block, /[$][0-9]/);
  }
});
test('FDA label citation is distinct from price and eligibility', () => {
  const block = section(read('mounjaro-cost/index.html'), 'mounjaro-fda-label-2026-12');
  assert.match(block, /not established\s+a causal relationship/);
  assert.match(block, /does not establish a change in price, insurance\s+coverage or eligibility/);
  assert.match(block, /215866s065lbl[.]pdf/);
});
