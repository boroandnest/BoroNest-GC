import test from 'node:test';
import assert from 'node:assert/strict';
import { priceQuote } from './quote.js';
import { normalizeItem, parsePrice, buildActorInput } from './apify.js';

test('cost-plus and fixed both itemize and add up', () => {
  const q = priceQuote([
    { kind: 'material', description: 'Vanity', qty: 1, unitCost: 499 },
    { kind: 'material', description: 'Tile', qty: 60, unitCost: 3.48 },
    { kind: 'labor', description: 'Tile setter', qty: 16, unitCost: 75 }
  ], { feePct: 12, pmPct: 8, contingencyPct: 10, marginPct: 22 });
  assert.equal(q.direct, 499 + 208.8 + 1200);
  assert.equal(q.costPlus.total, Math.round(q.direct * 1.12 * 100) / 100);
  const sum = q.fixed.lines.reduce((a, l) => a + Math.round(l.price * 100), 0) / 100;
  assert.equal(sum, q.fixed.total);
  assert.ok(Math.abs(q.fixed.total - q.direct * 1.18 / 0.78) <= 0.01); // PM + contingency are cent-rounded first
});

test('sales tax hits materials only', () => {
  const q = priceQuote([{ kind: 'material', qty: 1, unitCost: 100 }, { kind: 'labor', qty: 1, unitCost: 100 }], { taxPct: 8.875, feePct: 0 });
  assert.equal(q.direct, 208.88);
});

test('scraped items normalize across field names', () => {
  assert.equal(parsePrice('$1,299.00'), 1299);
  assert.deepEqual(normalizeItem({ productName: 'Toilet', currentPrice: 179.5, itemId: 123, productUrl: '/p/x/123' }).url, 'https://www.homedepot.com/p/x/123');
  assert.equal(normalizeItem({ title: 'no price' }), null);
  const input = buildActorInput({ query: 'vanity', maxItems: 5, storeId: '6177' });
  assert.deepEqual(input.keywords, ['vanity']);
  assert.equal(input.maxProductsPerSearch, 5);
  assert.deepEqual(input.storeIds, ['6177']);
});
