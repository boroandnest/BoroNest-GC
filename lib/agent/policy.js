// What Nest may say to whom. Every message Nest drafts for someone outside
// B&N (a client, a prospect, a sub) passes guard() before staff see it and
// again before it is sent; a failing message is never sent.
//
//   client / prospect : their own project, schedule, documents they owe,
//                       their own quote and their own bids. Never margins,
//                       costs, fees we pay, other clients, market benchmarks
//                       or any competitor.
//   sub               : their documents (COI, licenses) and schedule. Never
//                       the client's price, our margins or other subs' rates.
//   team              : everything operational; no revenue (see visibility.js).
//   staff             : everything.

export const EXTERNAL = ['client', 'prospect', 'sub'];

// Words that mean internal economics. Matched as whole words, case-blind.
const INTERNAL_TERMS = [
  'margin', 'markup', 'mark-up', 'cost basis', 'our cost', 'gross profit', 'benchmark', 'market rate', 'market median',
  'competitor', 'competitors', 'rate card', 'contingency reserve', 'referral fee', 'kickback', 'internal only'
];

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Returns a list of problems; empty means the text is safe for `audience`.
// `forbiddenNames` are competitor firm names (from the latest benchmark
// import) and other clients' names; `allowedAmounts` are dollar figures
// this audience is allowed to see (e.g. the client's own quote).
export function guard(text, { audience, forbiddenNames = [], allowedAmounts = [] } = {}) {
  if (!EXTERNAL.includes(audience)) return [];
  const t = String(text || '');
  const problems = [];
  for (const term of INTERNAL_TERMS) {
    if (new RegExp(`\\b${esc(term)}\\b`, 'i').test(t)) problems.push(`mentions "${term}"`);
  }
  for (const name of forbiddenNames) {
    const n = String(name || '').trim();
    if (n.length >= 4 && new RegExp(`\\b${esc(n)}\\b`, 'i').test(t)) problems.push(`names ${n}`);
  }
  const allowed = new Set(allowedAmounts.map(a => Math.round(Number(a))));
  for (const m of t.matchAll(/\$\s?([\d,]+(?:\.\d+)?)(\s?[kK])?/g)) {
    const v = Math.round(Number(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1));
    if (!allowed.has(v)) problems.push(`contains a dollar figure (${m[0].trim()}) that isn't theirs`);
  }
  return problems;
}
