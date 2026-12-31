import test from 'node:test';
import assert from 'node:assert/strict';
import { requiredDocs, checklist, typeOf, DOC_TYPES, DOC_GROUPS } from './catalog.js';

test('co-op ALT-2 job needs board docs, contract, drawings and the ALT-2 permit', () => {
  assert.deepEqual(requiredDocs({ buildingKind: 'coop', filing: 'alt2' }),
    ['building_requirements', 'alteration_agreement', 'board_package', 'board_approval', 'contract', 'architectural', 'trade_drawings', 'permit_alt2']);
});

test('ALT-1 swaps the permit and adds an engineer letter; cosmetic house job needs only a contract', () => {
  const r = requiredDocs({ buildingKind: 'house', filing: 'alt1' });
  assert.ok(r.includes('permit_alt1') && r.includes('structural') && !r.includes('permit_alt2') && !r.includes('alteration_agreement'));
  assert.deepEqual(requiredDocs({ buildingKind: 'house', filing: 'none' }), ['contract']);
});

test('checklist status: missing, received, best review wins; legacy categories still count', () => {
  const rows = checklist({ buildingKind: 'condo', filing: 'none' }, [
    { id: 'a', docType: 'alteration_agreement', reviewStatus: 'needs_changes' },
    { id: 'b', docType: 'alteration_agreement', reviewStatus: 'approved' },
    { id: 'c', category: 'Contracts' }
  ]);
  const by = Object.fromEntries(rows.map(r => [r.key, r]));
  assert.equal(by.alteration_agreement.status, 'approved');
  assert.equal(by.alteration_agreement.document.id, 'b');
  assert.equal(by.contract.status, 'received');
  assert.equal(by.board_approval.status, 'missing');
  assert.equal(typeOf({ category: 'Permits' }).key, 'permit_alt2');
});

test('every type sits in a known group', () => {
  for (const t of DOC_TYPES) assert.ok(DOC_GROUPS.includes(t.group), t.key);
});
