import { getCollection } from '@/lib/mongo';
import { route, json, requireStaff } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Staff inbox of quotes saved on the price guide: contact, the range they
// saw, layout pick, uploaded floorplans / competing quotes, rendering asks.
export const GET = route(async ({ user, url }) => {
  requireStaff(user);
  const filter = {};
  if (url.searchParams.get('rendering') === '1') filter['rendering.requested'] = true;
  if (url.searchParams.get('files') === '1') filter['attachments.0'] = { $exists: true };
  // Follow-ups due: open requests whose follow-up date is today or earlier.
  const due = url.searchParams.get('due') === '1';
  if (due) {
    const endOfDay = new Date(); endOfDay.setHours(23, 59, 59, 999);
    filter.status = { $in: ['captured', 'contacted', 'walkthrough'] };
    filter.followUpAt = { $lte: endOfDay };
  }
  const quotes = await (await getCollection('rate_quotes'))
    .find(filter, { projection: { _id: 0 } })
    .sort(due ? { followUpAt: 1 } : { createdAt: -1 }).limit(150).toArray();
  return json({ quotes });
});
