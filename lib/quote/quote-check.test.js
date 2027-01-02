import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readQuoteCheck, publicQuoteCheck, gapSentence, gaps } from './quote-check.js';

test('labels bids by letter and drops blank totals', () => {
  const qc = readQuoteCheck({ bnTotal: '$28,000', bids: [{ total: '33000', internalName: 'Acme GC' }, { total: '' }, { total: 37000 }], openItems: ['Tile allowances', ' '] });
  assert.equal(qc.bnTotal, 28000);
  assert.deepEqual(qc.bids.map(b => [b.label, b.total]), [['Other bid A', 33000], ['Other bid B', 37000]]);
  assert.deepEqual(qc.openItems, ['Tile allowances']);
  assert.equal(qc.status, 'open');
});

test('cannot be marked matched while items are open', () => {
  assert.equal(readQuoteCheck({ status: 'matched', openItems: ['x'] }).status, 'open');
  assert.equal(readQuoteCheck({ status: 'matched', openItems: [] }).status, 'matched');
});

test('public view hides internal names and shows gaps only once matched', () => {
  const open = publicQuoteCheck(readQuoteCheck({ bnTotal: 28000, bids: [{ total: 33000, internalName: 'Acme GC' }], openItems: ['Filings'] }));
  assert.equal(JSON.stringify(open).includes('Acme'), false);
  assert.deepEqual(open.gaps, []);
  const done = publicQuoteCheck(readQuoteCheck({ bnTotal: 28000, bids: [{ total: 33000 }, { total: 25000 }], status: 'matched' }));
  assert.deepEqual(done.gaps.map(g => g.sentence), ['Boro&Nest is $5,000 lower than Other bid A.', 'Boro&Nest is $3,000 higher than Other bid B.']);
});

test('gap sentence covers a tie', () => {
  assert.equal(gapSentence({ label: 'Other bid A', amount: 0 }), 'Same total as Other bid A.');
  assert.deepEqual(gaps({ bnTotal: null, bids: [] }), []);
});
