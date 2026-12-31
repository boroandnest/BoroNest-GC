// Itemized quote math from pulled material prices + labor. Pure — the
// builder page runs it live and the API re-runs it on save, so a stored
// quote never trusts client arithmetic.
//
// Two ways to price the same lines:
//   cost-plus — every line at cost, plus one fee line (fee % of cost).
//   fixed     — one all-in price, built the way B&N prices packages
//               (PACKAGE_PRICING_DECISIONS): price = (direct + PM% + contingency%) / (1 − margin%).
//               Each line is marked up by the same factor so the itemization
//               adds up to the fixed total (rounding goes to the last line).

const cents = (n) => Math.round((Number(n) || 0) * 100);
const dollars = (c) => c / 100;

export const DEFAULTS = { feePct: 12, pmPct: 8, contingencyPct: 10, marginPct: 22, taxPct: 0 };

export function cleanLine(l) {
  return {
    kind: l.kind === 'labor' ? 'labor' : 'material',
    description: String(l.description || '').slice(0, 300),
    qty: Math.max(0, Number(l.qty) || 0),
    unit: String(l.unit || (l.kind === 'labor' ? 'hr' : 'each')).slice(0, 20),
    unitCost: Math.max(0, Math.round((Number(l.unitCost) || 0) * 100) / 100),
    sku: l.sku ? String(l.sku).slice(0, 60) : null,
    url: l.url ? String(l.url).slice(0, 500) : null,
    pullId: l.pullId ? String(l.pullId).slice(0, 60) : null
  };
}

function pct(v, d) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n < 100 ? n : d;
}

export function priceQuote(lines, settings = {}) {
  const s = {
    feePct: pct(settings.feePct, DEFAULTS.feePct),
    pmPct: pct(settings.pmPct, DEFAULTS.pmPct),
    contingencyPct: pct(settings.contingencyPct, DEFAULTS.contingencyPct),
    marginPct: pct(settings.marginPct, DEFAULTS.marginPct),
    taxPct: pct(settings.taxPct, DEFAULTS.taxPct)
  };
  const ls = (lines || []).map(cleanLine);
  // Sales tax applies to materials only.
  const costLines = ls.map(l => {
    const base = cents(l.qty * l.unitCost);
    const tax = l.kind === 'material' ? Math.round(base * s.taxPct / 100) : 0;
    return { ...l, costCents: base + tax };
  });
  const materialsC = costLines.filter(l => l.kind === 'material').reduce((a, l) => a + l.costCents, 0);
  const laborC = costLines.filter(l => l.kind === 'labor').reduce((a, l) => a + l.costCents, 0);
  const directC = materialsC + laborC;

  const feeC = Math.round(directC * s.feePct / 100);
  const costPlus = {
    lines: costLines.map(l => ({ ...l, price: dollars(l.costCents) })),
    fee: dollars(feeC),
    total: dollars(directC + feeC)
  };

  const pmC = Math.round(directC * s.pmPct / 100);
  const contC = Math.round(directC * s.contingencyPct / 100);
  const fixedTotalC = s.marginPct >= 100 ? 0 : Math.round((directC + pmC + contC) / (1 - s.marginPct / 100));
  const factor = directC > 0 ? fixedTotalC / directC : 0;
  let allocated = 0;
  const fixedLines = costLines.map((l, i) => {
    const c = i === costLines.length - 1 ? fixedTotalC - allocated : Math.round(l.costCents * factor);
    allocated += c;
    return { ...l, price: dollars(c) };
  });
  const fixed = { lines: fixedLines, total: dollars(fixedTotalC), pm: dollars(pmC), contingency: dollars(contC), margin: dollars(fixedTotalC - directC - pmC - contC) };

  return {
    settings: s,
    materials: dollars(materialsC), labor: dollars(laborC), direct: dollars(directC),
    costPlus, fixed
  };
}
