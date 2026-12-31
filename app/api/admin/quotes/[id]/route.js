import { getCollection } from '@/lib/mongo';
import { route, json, readJson, requireStaff, str, HttpError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STATUSES = ['captured', 'contacted', 'walkthrough', 'won', 'lost'];
const RENDER_STATUSES = ['requested', 'in_progress', 'sent'];

// Staff: move a quote request along, and track its rendering.
export const PATCH = route(async ({ request, params, user }) => {
  requireStaff(user);
  const { id } = params;
  const body = await readJson(request);
  const quotes = await getCollection('rate_quotes');
  const q = await quotes.findOne({ id });
  if (!q) throw new HttpError(404, 'Quote not found');
  const set = { updatedAt: new Date() };
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) throw new HttpError(422, 'Unknown status');
    set.status = body.status;
  }
  if (body.renderingStatus !== undefined) {
    if (!q.rendering?.requested) throw new HttpError(422, 'No rendering was requested on this quote');
    if (!RENDER_STATUSES.includes(body.renderingStatus)) throw new HttpError(422, 'Unknown rendering status');
    set['rendering.status'] = body.renderingStatus;
    set['rendering.updatedBy'] = user?.name || user?.email || 'staff';
  }
  if (body.staffNote !== undefined) set.staffNote = str(body.staffNote, 2000) || null;
  await quotes.updateOne({ id }, { $set: set });
  return json({ quote: await quotes.findOne({ id }, { projection: { _id: 0 } }) });
});
