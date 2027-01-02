import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guard } from './policy.js';

test('staff and team messages are not filtered', () => {
  assert.deepEqual(guard('Our margin on Example Builders Co is 35%', { audience: 'staff', forbiddenNames: ['Example Builders Co'] }), []);
});

test('blocks internal economics and competitor names for clients', () => {
  const p = guard('We beat Example Builders Co on margin and the market rate.', { audience: 'client', forbiddenNames: ['Example Builders Co'] });
  assert.ok(p.some(x => x.includes('margin')));
  assert.ok(p.some(x => x.includes('market rate')));
  assert.ok(p.some(x => x.includes('Example Builders Co')));
});

test('allows the client their own figures only', () => {
  assert.deepEqual(guard('Your quote is $28,000.', { audience: 'client', allowedAmounts: [28000] }), []);
  assert.equal(guard('Other jobs like yours run $33k.', { audience: 'client', allowedAmounts: [28000] }).length, 1);
});

test('subs get no dollar figures by default', () => {
  assert.equal(guard('The client is paying $40,000.', { audience: 'sub' }).length, 1);
  assert.deepEqual(guard('Please upload your COI for 3215 Arlington.', { audience: 'sub' }), []);
});
