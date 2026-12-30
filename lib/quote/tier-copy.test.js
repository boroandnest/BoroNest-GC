import test from 'node:test';
import assert from 'node:assert/strict';
import { applyTierCopy, TIER_COPY } from './tier-copy.js';

test('known tiers get residential-inclusive copy but keep card pricing', () => {
  const t = applyTierCopy({ key: 'turnkey', name: 'Turnkey', feeLabel: '14% of cost of work', featured: false, forWho: 'Businesses only', addOns: [1] });
  assert.equal(t.forWho, TIER_COPY.turnkey.forWho);
  assert.equal(t.feeLabel, '14% of cost of work');
  assert.deepEqual(t.addOns, [1]);
  assert.ok(t.inclusions.some(i => /move-in/i.test(i)));
});

test('every tier mentions residential work', () => {
  for (const [k, c] of Object.entries(TIER_COPY)) {
    const text = [c.forWho, ...c.bestFor, ...c.inclusions].join(' ');
    assert.match(text, /home|apartment|co-op|condo|brownstone|move-in/i, k);
  }
});

test('unknown tier keeps its own copy', () => {
  const t = applyTierCopy({ key: 'other', forWho: 'x' });
  assert.equal(t.forWho, 'x');
  assert.deepEqual(t.bestFor, []);
});
