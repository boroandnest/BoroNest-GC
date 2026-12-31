import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUTS, readQuoteExtras, layoutOf } from './layouts.js';

test('every layout plan fits the 100 x 64 grid', () => {
  for (const l of LAYOUTS) {
    for (const [name, x, y, w, h] of l.plan) {
      assert.ok(x >= 0 && y >= 0 && x + w <= 100 && y + h <= 64, `${l.key}/${name} out of bounds`);
    }
  }
});

test('layout keys are unique', () => {
  assert.equal(new Set(LAYOUTS.map(l => l.key)).size, LAYOUTS.length);
  assert.equal(layoutOf('classic_six').label, 'Classic six (prewar)');
  assert.equal(layoutOf('nope'), null);
});

test('extras drop unknown values and cap attachments', () => {
  const id = '0b6f1a52-4b8e-4b8a-9a4e-2f1e6b3c9d10';
  const ids = Array.from({ length: 14 }, (_, i) => id.slice(0, -2) + String(i).padStart(2, '0'));
  const out = readQuoteExtras({ layoutKey: 'castle', buildingEra: 'medieval', attachmentIds: [...ids, 'x', 5, id, id], wantsRendering: 'yes', renderingNotes: 'warm oak' });
  assert.equal(out.layoutKey, null);
  assert.equal(out.buildingEra, null);
  assert.equal(out.attachmentIds.length, 10);
  assert.equal(out.wantsRendering, false);
  assert.equal(out.renderingNotes, null);
});

test('extras keep valid picks and rendering notes', () => {
  const out = readQuoteExtras({ layoutKey: 'railroad', buildingEra: 'prewar', wantsRendering: true, renderingNotes: '  warm oak, matte black fixtures  ', wantsComparison: true });
  assert.deepEqual(out, { layoutKey: 'railroad', buildingEra: 'prewar', attachmentIds: [], wantsComparison: true, wantsRendering: true, renderingNotes: 'warm oak, matte black fixtures' });
});
