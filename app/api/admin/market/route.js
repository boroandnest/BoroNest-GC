import { getCollection } from '@/lib/mongo';
import { route, json, requireInternal } from '@/lib/api';
import { isStaff } from '@/lib/auth';
import { getPublishedCard } from '@/lib/quote/store';
import { position, teamView } from '@/lib/market/benchmarks';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// INTERNAL. Latest market benchmark import, with where B&N's published
// prices sit. Staff get firm-level rows and source links; Team members get
// the medians only. Nothing here is ever sent to a client or prospect.
export const GET = route(async ({ user }) => {
  requireInternal(user);
  const latest = await (await getCollection('market_benchmarks')).find({}, { projection: { _id: 0 } }).sort({ importedAt: -1 }).limit(1).next();
  if (!latest) return json({ benchmark: null });
  const card = await getPublishedCard().catch(() => null);
  const price = key => {
    const c = card?.concepts?.find(x => x.conceptKey === key);
    if (!c) return null;
    const lo = Number(String(c.psfLo ?? '').replace(/[^0-9.]/g, ''));
    return Number.isFinite(lo) && lo > 0 ? { lo, hi: c.psfHi != null ? Number(String(c.psfHi).replace(/[^0-9.]/g, '')) : null, basis: c.priceBasis || 'psf', label: c.label } : null;
  };
  const summary = latest.summary.map(s => {
    const bn = s.conceptKey ? price(s.conceptKey) : null;
    // Compare like with like: a per-project package against per-sf market
    // prices is not a comparison.
    const comparable = bn && ((bn.basis === 'project') === (s.unit === 'project'));
    return { ...s, bn, where: comparable ? position(bn.lo, s.typical) : { label: bn ? 'Different pricing unit' : 'No price set yet', pct: null } };
  });
  const base = { checkedAt: latest.checkedAt, importedAt: latest.importedAt, rateCardVersion: card?.version ?? null };
  if (!isStaff(user)) return json({ benchmark: { ...base, summary: teamView(summary) }, scope: 'team' });
  return json({ benchmark: { ...base, fileName: latest.fileName, importedBy: latest.importedBy, summary, entries: latest.entries }, scope: 'staff' });
});
