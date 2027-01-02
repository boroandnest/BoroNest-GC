import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePriceRows, summarize, median, position, teamView } from './benchmarks.js';

const rows = [
  ['Project type', 'Firm', 'Group', 'Unit', 'Low', 'High', 'Midpoint', 'Scope and limits', 'Source'],
  ['Bathroom: full remodel', 'Sample Reno A', 'One of the 10', 'Per project', 30000, 50000, 40000, 'Full bathroom', 'https://x.example/a'],
  ['Bathroom: full remodel', 'Sample Reno B', 'One of the 10', 'Per project', 30000, 40000, 35000, 'Full bathroom', 'not a link'],
  ['Bathroom: full remodel', 'Sample Reno C', 'One of the 10', 'Per project', '$10,000', '25,000', null, 'Plumbing, tile', ''],
  ['Retail / boutique', 'Sample Commercial', 'One of the 10', 'Per sq ft', 120, 200, 160, 'Top end is open ("+")', ''],
  [null, null, null, null, null, null, null, null, null]
];

test('parses rows, skips headers and blanks, keeps only real links', () => {
  const e = parsePriceRows(rows);
  assert.equal(e.length, 4);
  assert.equal(e[0].conceptKey, 'bathroom_remodel');
  assert.equal(e[1].source, null);
  assert.equal(e[2].low, 10000);
  assert.equal(e[2].midpoint, 17500);
  assert.equal(e[3].unit, 'psf');
  assert.equal(e[3].openTop, true);
});

test('summary uses medians, like the workbook', () => {
  const s = summarize(parsePriceRows(rows));
  const bath = s.find(x => x.projectType === 'Bathroom: full remodel');
  assert.deepEqual([bath.firms, bath.low, bath.typical, bath.high, bath.evidence], [3, 30000, 35000, 40000, 'fair']);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test('position bands match the workbook', () => {
  assert.equal(position(230, 237.5).label, 'At market');
  assert.equal(position(170, 250).label, 'Below market');
  assert.equal(position(300, 250).label, 'Above market');
  assert.equal(position(null, 250).label, 'No price set yet');
});

test('team view drops per-firm detail', () => {
  const v = teamView([{ projectType: 'x', firms: 2, low: 1, typical: 2, high: 3, firmRows: [{ firm: 'A' }], sources: ['u'] }]);
  assert.equal(v[0].firmRows, undefined);
  assert.equal(v[0].sources, undefined);
});
