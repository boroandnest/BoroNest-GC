import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planActions } from './planner.js';
import { guard } from './policy.js';
import { emptyStats, recordDecision } from './learning.js';

const NOW = new Date('2027-01-10T15:00:00Z').getTime();
const DAY = 86400000;
const project = { id: 'p1', name: 'Unit 3H', clientEmail: 'dana@example.com', clientName: 'Dana Ruiz', buildingKind: 'coop', filing: 'none', phase: 'Construction', percentComplete: 40, createdAt: new Date(NOW - 30 * DAY) };

test('suggests client documents, sub COI and a weekly update', () => {
  const a = planActions({
    now: NOW, projects: [project],
    documents: { p1: [{ docType: 'building_requirements', reviewStatus: 'approved' }] },
    parties: { p1: [{ role: 'sub', status: 'accepted', userEmail: 'sub@x.com', userId: 'u9', userName: 'Luis' }] },
    cois: { p1: [] }
  });
  assert.deepEqual(a.map(x => x.kind).sort(), ['client_docs_reminder', 'client_weekly_update', 'sub_coi_reminder']);
  const docs = a.find(x => x.kind === 'client_docs_reminder');
  assert.match(docs.body, /Alteration agreement/);
  assert.doesNotMatch(docs.body, /insurance & work rules/); // already approved
});

test('a pending COI counts as on file', () => {
  const a = planActions({ now: NOW, projects: [project], parties: { p1: [{ role: 'sub', status: 'accepted', userEmail: 's@x', userId: 'u9' }] }, cois: { p1: [{ holderId: 'u9', status: 'pending' }] }, lastClientUpdate: { p1: new Date(NOW) } });
  assert.equal(a.some(x => x.kind === 'sub_coi_reminder'), false);
});

test('no duplicate while one is open, and cadence stretches after dismissals', () => {
  const base = { now: NOW, projects: [project], lastClientUpdate: { p1: new Date(NOW) }, documents: { p1: [] } };
  assert.equal(planActions({ ...base, history: [{ key: 'client_docs_reminder:p1', status: 'suggested', createdAt: new Date(NOW - DAY) }] }).some(x => x.kind === 'client_docs_reminder'), false);
  const decided = [{ key: 'client_docs_reminder:p1', status: 'dismissed', decidedAt: new Date(NOW - 5 * DAY) }];
  assert.equal(planActions({ ...base, history: decided }).some(x => x.kind === 'client_docs_reminder'), true);
  let s = emptyStats('client_docs_reminder');
  for (let i = 0; i < 4; i++) s = recordDecision(s, { decision: 'dismissed' });
  assert.equal(planActions({ ...base, history: decided, stats: { client_docs_reminder: s } }).some(x => x.kind === 'client_docs_reminder'), false);
});

test('every external draft passes the guard', () => {
  const a = planActions({
    now: NOW, projects: [project], documents: { p1: [] },
    quotes: [{ id: 'q1', status: 'captured', followUpAt: new Date(NOW - DAY), contactEmail: 'a@b.co', contactName: 'Ann Lee', publicRef: 'BN-Q-1', result: { totalLo: 20000, totalHi: 20000 } }]
  });
  assert.ok(a.some(x => x.kind === 'quote_follow_up'));
  for (const x of a) assert.deepEqual(guard(`${x.subject}\n${x.body}`, { audience: x.audience, allowedAmounts: x.allowedAmounts, forbiddenNames: ['Example Builders Co'] }), [], x.kind);
});

test('stale market data and open Quote Checks go to staff', () => {
  const a = planActions({ now: NOW, benchmark: { checkedAt: '2026-09-01' }, quotes: [{ id: 'q2', status: 'won', contactName: 'Bo', quoteCheck: { status: 'open', updatedAt: new Date(NOW - 4 * DAY), openItems: ['Filings'] } }] });
  assert.deepEqual(a.map(x => [x.kind, x.audience]).sort(), [['benchmark_stale', 'staff'], ['quote_check_open', 'staff']]);
});
