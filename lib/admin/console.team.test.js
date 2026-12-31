import test from 'node:test';
import assert from 'node:assert/strict';
import { teamConsoleView } from './console.js';

const full = {
  totals: { activeProjects: 4, gmpUnderManagement: '1988600.00', contingencyRemaining: '0.00', buildings: 2, coisExpiring: 1, milestonesAwaiting: 3, pendingUsers: 2, scopingCalls: 5 },
  attention: [
    { kind: 'contingency_low', severity: 'warn' },
    { kind: 'milestone_failed', severity: 'problem' },
    { kind: 'coi_expiring_7', severity: 'problem' },
    { kind: 'user_pending', severity: 'warn' }
  ],
  projects: [{ id: 'p1', code: 'BN-1', name: 'Noho', phase: 'design', adjustedCeiling: '485000.00', contingencyRemaining: '0.00', pctRemaining: 0, band: 'alert', pendingChangeOrders: 1 }],
  calendar: { month: '2026-12', days: [{ date: '2026-12-31', items: [
    { title: 'Release due — Design', href: '/admin/projects/p1/milestones' },
    { title: 'Certificate expires', href: '/admin/insurance' }
  ] }] }
};

test('team console carries no revenue or admin queues', () => {
  const v = teamConsoleView(full);
  const text = JSON.stringify(v);
  for (const banned of ['gmpUnderManagement', 'contingencyRemaining', 'adjustedCeiling', 'pctRemaining', 'milestonesAwaiting', 'pendingUsers', 'scopingCalls', '1988600', '485000', 'Release due']) {
    assert.ok(!text.includes(banned), `leaked ${banned}`);
  }
  assert.equal(v.totals.activeProjects, 4);
  assert.deepEqual(v.attention.map(a => a.kind), ['coi_expiring_7']);
  assert.equal(v.problemCount, 1);
  assert.equal(v.calendar.days[0].items.length, 1);
  assert.equal(v.teamView, true);
});
