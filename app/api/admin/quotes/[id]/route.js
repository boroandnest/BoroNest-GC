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
  if (body.followUpAt !== undefined) {
    if (body.followUpAt === null || body.followUpAt === '') set.followUpAt = null;
    else {
      const d = new Date(body.followUpAt);
      if (Number.isNaN(d.getTime())) throw new HttpError(422, 'Invalid follow-up date');
      set.followUpAt = d;
    }
  }
  const update = { $set: set };
  // Logging a follow-up records who reached out and how, and moves a new
  // request to "contacted".
  if (body.logFollowUp) {
    const how = ['call', 'email', 'text', 'meeting'].includes(body.logFollowUp.method) ? body.logFollowUp.method : 'call';
    update.$push = { followUps: { at: new Date(), by: user?.name || user?.email || 'staff', method: how, note: str(body.logFollowUp.note, 1000) || null } };
    set.lastContactAt = new Date();
    if (q.status === 'captured' && body.status === undefined) set.status = 'contacted';
  }
  await quotes.updateOne({ id }, update);
  return json({ quote: await quotes.findOne({ id }, { projection: { _id: 0 } }) });
});
