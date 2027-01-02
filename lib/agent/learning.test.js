import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyStats, recordDecision, approvalRate, cadenceMultiplier, autoSendReady, canAutoSend } from './learning.js';

const run = (kind, seq) => seq.reduce((s, d) => recordDecision(s, typeof d === 'string' ? { decision: d } : d), emptyStats(kind));

test('confidence starts at 50% and follows approvals', () => {
  assert.equal(approvalRate(emptyStats('x')), 0.5);
  assert.ok(approvalRate(run('x', ['approved', 'approved', 'approved'])) > 0.75);
});

test('kinds that get dismissed are suggested less often', () => {
  assert.equal(cadenceMultiplier(run('x', ['dismissed', 'dismissed'])), 1);
  assert.equal(cadenceMultiplier(run('x', ['dismissed', 'dismissed', 'approved'])), 2);
  assert.equal(cadenceMultiplier(run('x', ['dismissed', 'dismissed', 'dismissed', 'dismissed'])), 3);
});

test('edits become style examples, newest first', () => {
  const s = run('x', [{ decision: 'edited', editedBody: 'v1' }, { decision: 'edited', editedBody: 'v2' }]);
  assert.deepEqual(s.examples, ['v2', 'v1']);
});

test('auto-send needs an eligible kind, a track record and a switch', () => {
  const good = run('sub_coi_reminder', Array(12).fill('approved'));
  assert.equal(autoSendReady(good), true);
  assert.equal(canAutoSend(good), false);
  assert.equal(canAutoSend({ ...good, autoSend: true }), true);
  assert.equal(autoSendReady(run('client_weekly_update', Array(12).fill('approved'))), false);
  assert.equal(autoSendReady(run('sub_coi_reminder', Array(8).fill('approved'))), false);
});

test('dismissals switch auto-send back off', () => {
  let s = { ...run('sub_coi_reminder', Array(10).fill('approved')), autoSend: true };
  for (let i = 0; i < 4; i++) s = recordDecision(s, { decision: 'dismissed' });
  assert.equal(s.autoSend, false);
});
