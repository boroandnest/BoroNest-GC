// Market rate benchmarks: what NYC contractors publish, by project type.
// INTERNAL ONLY. Firm names, figures and source links never leave staff
// screens. Clients see their own bids (Quote Check), never these.
//
// Data arrives as the "Price Data" sheet of the benchmark workbook, one row
// per firm per project type: Project type | Firm | Group | Unit | Low | High
// | Midpoint | Scope and limits | Source.

// Workbook project types -> our rate card concept keys.
export const TYPE_TO_CONCEPT = {
  'Bathroom: full remodel': 'bathroom_remodel',
  'Kitchen: full remodel': 'kitchen_remodel',
  'Apartment: cosmetic': 'cosmetic_refresh',
  'Retail / boutique': 'boutique_retail',
  'Coffee shop / fast casual': 'coffee_fast_casual',
  'Bar / lounge': 'bar_lounge',
  'Full-service restaurant': 'full_service_restaurant',
  'Office: standard build-out': 'mid_range_office',
  'Medical / dental office': 'medical_specialized'
};

const num = v => {
  if (v == null || v === '') return null;
  if (typeof v === 'object' && v.result !== undefined) v = v.result; // formula cell
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[$,\s]/g, ''));
  return Number.isFinite(n) ? n : null;
};
const text = (v, n = 300) => {
  if (v == null) return '';
  if (typeof v === 'object') v = v.text || v.hyperlink || v.result || '';
  return String(v).trim().slice(0, n);
};

// Rows (arrays of cell values, already sliced to start at "Project type")
// -> clean entries. Header rows and blank rows are skipped.
export function parsePriceRows(rows) {
  const out = [];
  for (const r of rows) {
    const [type, firm, group, unit, lo, hi, mid, scope, source] = r;
    const projectType = text(type, 80);
    const low = num(lo); const high = num(hi);
    if (!projectType || projectType === 'Project type' || !text(firm) || low == null || high == null) continue;
    const u = text(unit, 30).toLowerCase();
    out.push({
      projectType,
      conceptKey: TYPE_TO_CONCEPT[projectType] || null,
      firm: text(firm, 120),
      group: text(group, 40) || null,
      unit: u.includes('sq') ? 'psf' : 'project',
      low, high,
      midpoint: num(mid) ?? (low + high) / 2,
      openTop: /"\+"|or more|open/i.test(text(scope, 500)),
      scope: text(scope, 500),
      source: /^https?:\/\//.test(text(source, 500)) ? text(source, 500) : null
    });
  }
  return out;
}

export function median(xs) {
  const a = xs.filter(x => Number.isFinite(x)).sort((p, q) => p - q);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

// Per project type: how many firms, and the medians of their low, midpoint
// and high — the workbook's "Low / Typical / High".
export function summarize(entries) {
  const by = new Map();
  for (const e of entries) {
    if (!by.has(e.projectType)) by.set(e.projectType, []);
    by.get(e.projectType).push(e);
  }
  return [...by.entries()].map(([projectType, list]) => ({
    projectType,
    conceptKey: list[0].conceptKey,
    unit: list[0].unit,
    firms: new Set(list.map(e => e.firm)).size,
    low: median(list.map(e => e.low)),
    typical: median(list.map(e => e.midpoint)),
    high: median(list.map(e => e.high)),
    evidence: list.length >= 5 ? 'stronger' : list.length >= 3 ? 'fair' : 'thin'
  }));
}

// Where a B&N price sits against the typical market price. Within ±5% is
// "at market", matching the workbook.
export function position(bnPrice, typical) {
  if (!Number.isFinite(bnPrice) || !Number.isFinite(typical) || typical <= 0) return { label: 'No price set yet', pct: null };
  const pct = (bnPrice - typical) / typical;
  return { label: pct < -0.05 ? 'Below market' : pct > 0.05 ? 'Above market' : 'At market', pct };
}

// What a Team member (PM, foreman…) may see: the medians and talking
// points, never firm names, figures per firm or links.
export function teamView(summary) {
  return summary.map(({ projectType, conceptKey, unit, firms, low, typical, high, evidence, bn, where }) =>
    ({ projectType, conceptKey, unit, firms, low, typical, high, evidence, bn, where }));
}
