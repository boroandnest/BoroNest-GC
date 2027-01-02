// Private Quote Check: a homeowner's own bids side by side with ours.
// Staff enter the bids they were sent (with the contractor's name, kept
// internal); the homeowner sees "Other bid A / B", the totals, what still
// needs matching, and, once scope is matched, the dollar gap whichever way
// it goes. Competitor names and market benchmarks never appear here.

const LETTERS = 'ABCDEFGH';
const money = v => {
  if (v == null || (typeof v === 'string' && !v.trim())) return null;
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && n >= 0 && n < 100000000 ? Math.round(n) : null;
};
const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

export function readQuoteCheck(body = {}) {
  const bids = (Array.isArray(body.bids) ? body.bids : []).slice(0, 6)
    .map((b, i) => ({ id: s(b.id, 40) || `bid${i}`, total: money(b.total), internalName: s(b.internalName, 120) || null }))
    .filter(b => b.total != null)
    .map((b, i) => ({ ...b, label: `Other bid ${LETTERS[i]}` }));
  const openItems = (Array.isArray(body.openItems) ? body.openItems : [])
    .map(x => s(x, 140)).filter(Boolean).slice(0, 10);
  return {
    projectLabel: s(body.projectLabel, 60) || 'project',
    bnTotal: money(body.bnTotal),
    bids,
    openItems,
    // "Matched" only when staff say so and nothing is left open.
    status: body.status === 'matched' && openItems.length === 0 ? 'matched' : 'open'
  };
}

// Gap between our total and each bid. Positive = we are lower.
export function gaps(qc) {
  if (qc.bnTotal == null) return [];
  return qc.bids.map(b => ({ label: b.label, amount: b.total - qc.bnTotal }));
}

export function gapSentence(g) {
  if (!g) return null;
  const abs = `$${Math.abs(g.amount).toLocaleString('en-US')}`;
  if (g.amount === 0) return `Same total as ${g.label}.`;
  return g.amount > 0 ? `Boro&Nest is ${abs} lower than ${g.label}.` : `Boro&Nest is ${abs} higher than ${g.label}.`;
}

// What the homeowner's link returns: no internal names, no notes.
export function publicQuoteCheck(qc) {
  if (!qc) return null;
  const matched = qc.status === 'matched';
  return {
    projectLabel: qc.projectLabel,
    bnTotal: qc.bnTotal,
    bids: qc.bids.map(({ label, total }) => ({ label, total })),
    openItems: matched ? [] : qc.openItems,
    status: qc.status,
    gaps: matched ? gaps(qc).map(g => ({ ...g, sentence: gapSentence(g) })) : []
  };
}
