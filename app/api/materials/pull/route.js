import { v4 as uuid } from 'uuid';
import { getCollection } from '@/lib/mongo';
import { route, json, readJson, requireInternal, HttpError } from '@/lib/api';
import { canPullMaterials } from '@/lib/auth';
import { pullPrices, MaterialsError, actorId } from '@/lib/materials/apify';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// POST { query, maxItems?, storeId?, projectId? } — run a live price pull.
// storeId = a Home Depot store number (blank searches online prices).
// Admins and Team Leads only (each pull costs Apify credits). Every pull is
// stored with who ran it, so the whole team can see past results.
export const POST = route(async ({ request, user }) => {
  requireInternal(user);
  if (!canPullMaterials(user)) throw new HttpError(403, 'Only admins and Team Leads can pull live prices. You can still view past pulls.');
  const body = await readJson(request);
  const query = String(body.query || '').trim().slice(0, 120);
  if (query.length < 2) throw new HttpError(422, 'Type what you are looking for, e.g. "36 inch vanity"');
  const maxItems = Math.min(50, Math.max(1, Math.trunc(Number(body.maxItems) || 20)));
  const storeId = /^\d{3,5}$/.test(String(body.storeId || '')) ? String(body.storeId) : null;
  const projectId = body.projectId ? String(body.projectId).slice(0, 80) : null;

  let result;
  try {
    result = await pullPrices({ query, maxItems, storeId });
  } catch (e) {
    if (e instanceof MaterialsError) throw new HttpError(e.status, e.message);
    throw e;
  }
  const pull = {
    id: uuid(), query, storeId, projectId, source: 'homedepot', actor: actorId(),
    items: result.items.map(i => ({ ...i, itemId: uuid() })),
    rawCount: result.rawCount,
    pulledBy: { id: user.id, name: user.name || user.username || user.email, username: user.username || null, role: user.role, teamTitle: user.teamTitle || null },
    pulledAt: new Date()
  };
  await (await getCollection('material_pulls')).insertOne(pull);
  const { _id, ...out } = pull;
  return json({ pull: out });
});
