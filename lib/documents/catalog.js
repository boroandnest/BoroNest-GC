// Project document types and the "what the building and DOB need" checklist.
//
// Each project records two facts staff/team set on the Documents tab:
//   buildingKind — 'coop' | 'condo' | 'rental' | 'house' | 'commercial'
//   filing       — DOB filing: 'none' | 'alt2' | 'alt1'
// ALT-2: most NYC kitchen, bath and apartment gut renovations — several types
//        of work (moving gas, plumbing, outlets) with no change to the
//        building's use, exits (egress) or occupancy.
// ALT-1: the work changes use, egress or occupancy (needs a new/amended C of O).
// (Source: NYC DOB. DOB NOW labels these "Alteration" and "Alteration CO".)
//
// `group` is stored as the document's `category`, so existing documents
// (Contracts / Permits / Drawings / Change Orders / Invoices) keep working.
// `from`: who normally provides it — 'client' (owner / their board), 'bn', or 'either'.

export const DOC_GROUPS = ['Building & Board', 'Contracts', 'Drawings', 'Permits', 'Change Orders', 'Invoices', 'Other'];

export const DOC_TYPES = [
  { key: 'alteration_agreement', label: 'Alteration agreement (signed)', group: 'Building & Board', from: 'client',
    help: 'The co-op or condo’s alteration agreement, signed by the owner. Managing agents usually send it with the insurance (COI) requirements.' },
  { key: 'building_requirements', label: 'Building insurance & work rules', group: 'Building & Board', from: 'client',
    help: 'The building’s COI requirements (certificate holder, additional insureds, limits) plus work hours, elevator and deposit rules.' },
  { key: 'board_package', label: 'Board / alteration plans package', group: 'Building & Board', from: 'either',
    help: 'Plans and scope submitted to the board or managing agent for approval.' },
  { key: 'board_approval', label: 'Board / managing agent approval', group: 'Building & Board', from: 'client',
    help: 'Written approval from the board, managing agent or building architect.' },
  { key: 'contract', label: 'Signed agreement / contract', group: 'Contracts', from: 'bn' },
  { key: 'architectural', label: 'Architectural drawings', group: 'Drawings', from: 'bn' },
  { key: 'trade_drawings', label: 'Trade drawings (plumbing, electrical, mechanical)', group: 'Drawings', from: 'bn' },
  { key: 'structural', label: 'Structural / engineer letter', group: 'Drawings', from: 'bn' },
  { key: 'permit_alt2', label: 'DOB permit: ALT-2 (Alteration)', group: 'Permits', from: 'bn',
    help: 'No change to use, exits or occupancy. Most kitchen, bath and gut renovations.' },
  { key: 'permit_alt1', label: 'DOB permit: ALT-1 (Alteration CO)', group: 'Permits', from: 'bn',
    help: 'Changes use, egress or occupancy.' },
  { key: 'permit_plumbing', label: 'Plumbing / gas permit', group: 'Permits', from: 'bn' },
  { key: 'permit_electrical', label: 'Electrical permit', group: 'Permits', from: 'bn' },
  { key: 'signoffs', label: 'Inspections & sign-offs', group: 'Permits', from: 'bn' },
  { key: 'change_order', label: 'Change order', group: 'Change Orders', from: 'bn' },
  { key: 'invoice', label: 'Invoice', group: 'Invoices', from: 'bn' },
  { key: 'other', label: 'Other', group: 'Other', from: 'either' }
];

const BY_KEY = Object.fromEntries(DOC_TYPES.map(t => [t.key, t]));
export const docType = (key) => BY_KEY[key] || null;

// Legacy documents carry only a category; map them onto a type for display.
const LEGACY = { Contracts: 'contract', Permits: 'permit_alt2', Drawings: 'architectural', 'Change Orders': 'change_order', Invoices: 'invoice' };
export function typeOf(doc) {
  return docType(doc.docType) || docType(LEGACY[doc.category]) || docType('other');
}

export const BUILDING_KINDS = { coop: 'Co-op', condo: 'Condo', rental: 'Rental building', house: 'House / townhouse', commercial: 'Commercial space' };
export const FILINGS = {
  none: 'No DOB filing (cosmetic work)',
  alt2: 'ALT-2: no change to use, exits or occupancy',
  alt1: 'ALT-1: changes use, exits or occupancy'
};

// Required document keys for a project, in the order to collect them.
export function requiredDocs({ buildingKind, filing } = {}) {
  const req = [];
  if (buildingKind === 'coop' || buildingKind === 'condo') req.push('building_requirements', 'alteration_agreement', 'board_package', 'board_approval');
  req.push('contract');
  if (filing === 'alt2' || filing === 'alt1') req.push('architectural', 'trade_drawings', filing === 'alt1' ? 'permit_alt1' : 'permit_alt2');
  if (filing === 'alt1') req.push('structural');
  return req;
}

// Checklist rows: required type + the best document on file for it.
// approved beats received beats needs_changes; missing when nothing uploaded.
const RANK = { approved: 3, received: 2, needs_changes: 1 };
export function checklist(project, documents = []) {
  return requiredDocs(project).map(key => {
    const docs = documents.filter(d => typeOf(d).key === key);
    const score = (d) => (d ? RANK[d.reviewStatus || 'received'] || 0 : -1);
    const best = docs.reduce((b, d) => (score(d) > score(b) ? d : b), null);
    return { key, type: docType(key), status: best ? (best.reviewStatus || 'received') : 'missing', document: best, count: docs.length };
  });
}
