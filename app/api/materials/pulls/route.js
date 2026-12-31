import { getCollection } from '@/lib/mongo';
import { route, json, requireInternal } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET ?q=&limit= — past live price pulls, newest first. Every B&N staff and
// team member can read these (supplier costs, no client pricing); only admins
// and Team Leads can create them (../pull).
export const GET = route(async ({ request, user }) => {
  requireInternal(user);
  const url = new URL(request.url);
  const q = String(url.searchParams.get('q') || '').trim().slice(0, 120);
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 30));
  const filter = q ? { $or: [{ query: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }, { 'items.title': { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }] } : {};
  const pulls = await (await getCollection('material_pulls')).find(filter, { projection: { _id: 0 } }).sort({ pulledAt: -1 }).limit(limit).toArray();
  return json({ pulls });
});
