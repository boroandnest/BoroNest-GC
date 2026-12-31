import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHASES, PHASE_STAGES, projectProgress } from './phases.js';

test('stages cover every phase in order', () => {
  assert.deepEqual(PHASE_STAGES.map(s => s.id), PHASES);
});

test('progress clamps value and falls back to Discovery', () => {
  assert.deepEqual(projectProgress({ percentComplete: 140, phase: 'Nope' }), { value: 100, phase: 'Discovery', status: 'running' });
  assert.deepEqual(projectProgress({}), { value: 0, phase: 'Discovery', status: 'running' });
});

test('done only at Close-Out and 100%', () => {
  assert.equal(projectProgress({ percentComplete: 100, phase: 'Close-Out' }).status, 'done');
  assert.equal(projectProgress({ percentComplete: 100, phase: 'Punch List' }).status, 'running');
});

test('on-hold projects show a stopped bar', () => {
  assert.equal(projectProgress({ percentComplete: 40, phase: 'Construction', status: 'on_hold' }).status, 'error');
});
