import { v4 as uuid } from 'uuid';
import { getCollection } from '@/lib/mongo';
import { route, json, readJson, requireInternal, HttpError } from '@/lib/api';
import { canPullMaterials } from '@/lib/auth';
import { priceQuote, cleanLine } from '@/lib/materials/quote';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Itemized client quotes (cost-plus and fixed) built from pulled prices.
// These carry client pricing, so admins and Team Leads only.
function requirePricer(user) {
  requireInternal(user);
  if (!canPullMaterials(user)) throw new HttpError(403, 'Only admins and Team Leads can see or build quotes.');
}

export const GET = route(async ({ user }) => {
  requirePricer(user);
  const quotes = await (await getCollection('material_quotes')).find({}, { projection: { _id: 0 } }).sort({ updatedAt: -1 }).limit(50).toArray();
  return json({ quotes });
});

// POST { id?, title, projectId?, clientName?, method, settings, lines } — totals
// are recomputed here; client-side numbers are never stored as-is.
export const POST = route(async ({ request, user }) => {
  requirePricer(user);
  const body = await readJson(request);
  const title = String(body.title || '').trim().slice(0, 160) || 'Untitled quote';
  const lines = (Array.isArray(body.lines) ? body.lines : []).slice(0, 300).map(cleanLine);
  const priced = priceQuote(lines, body.settings || {});
  const now = new Date();
  const col = await getCollection('material_quotes');
  const doc = {
    title,
    projectId: body.projectId ? String(body.projectId).slice(0, 80) : null,
    clientName: String(body.clientName || '').slice(0, 160) || null,
    method: body.method === 'fixed' ? 'fixed' : 'cost_plus',
    settings: priced.settings, lines, totals: { direct: priced.direct, costPlus: priced.costPlus.total, fixed: priced.fixed.total },
    updatedAt: now, updatedBy: { id: user.id, name: user.name || user.username || user.email }
  };
  if (body.id) {
    const r = await col.updateOne({ id: String(body.id) }, { $set: doc });
    if (!r.matchedCount) throw new HttpError(404, 'Quote not found');
    return json({ quote: { id: String(body.id), ...doc } });
  }
  const created = { id: uuid(), ...doc, createdAt: now, createdBy: doc.updatedBy };
  await col.insertOne(created);
  const { _id, ...out } = created;
  return json({ quote: out });
});
