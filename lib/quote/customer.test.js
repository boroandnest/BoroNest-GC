import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normPhone, normEmail, sameCustomerFilter, customerAllowance, defaultFollowUp, FLOORPLAN_LIMIT } from './customer.js';

test('normalizes email and phone', () => {
  assert.equal(normEmail(' Dana@Example.com '), 'dana@example.com');
  assert.equal(normEmail('nope'), null);
  assert.equal(normPhone('+1 (917) 555-0142'), '9175550142');
  assert.equal(normPhone('555'), null);
});

test('same-customer filter matches on either field', () => {
  assert.deepEqual(sameCustomerFilter({ email: 'A@b.co', phone: '917-555-0142' }), { $or: [{ customerEmail: 'a@b.co' }, { customerPhone: '9175550142' }] });
  assert.equal(sameCustomerFilter({}), null);
});

test('allowance counts earlier floorplans and renderings', () => {
  assert.deepEqual(customerAllowance([]), { floorplansLeft: FLOORPLAN_LIMIT, freeRendering: true });
  const prev = [{ attachments: [{ purpose: 'floorplan' }, { purpose: 'competing_quote' }], rendering: { requested: true } }, { attachments: [{ purpose: 'floorplan' }, { purpose: 'floorplan' }] }];
  assert.deepEqual(customerAllowance(prev), { floorplansLeft: 0, freeRendering: false });
});

test('follow-up skips the weekend', () => {
  assert.equal(defaultFollowUp(new Date('2027-01-01T15:00:00Z')).getUTCDay(), 1); // Fri -> Mon
  assert.equal(defaultFollowUp(new Date('2026-12-30T15:00:00Z')).getUTCDay(), 4); // Wed -> Thu
});
