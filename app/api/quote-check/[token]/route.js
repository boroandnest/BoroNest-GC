import { getCollection } from '@/lib/mongo';
import { route, json, HttpError } from '@/lib/api';
import { rateLimit } from '@/lib/auth';
import { serverDerivedIp } from '@/lib/request-ip';
import { publicQuoteCheck } from '@/lib/quote/quote-check';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// PUBLIC by private link: the homeowner's Quote Check. Returns only what
// publicQuoteCheck allows (no contractor names, notes or contact details).
export const GET = route(async ({ request, params }) => {
  if (!rateLimit(`qc:${serverDerivedIp(request)}`, 60, 600000)) throw new HttpError(429, 'Too many requests');
  const token = String(params.token || '');
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw new HttpError(404, 'Not found');
  const q = await (await getCollection('rate_quotes')).findOne({ 'quoteCheck.shareToken': token }, { projection: { _id: 0, quoteCheck: 1, publicRef: 1, contactName: 1 } });
  if (!q) throw new HttpError(404, 'This Quote Check link is no longer active');
  return json({ publicRef: q.publicRef, firstName: String(q.contactName || '').split(' ')[0] || null, quoteCheck: publicQuoteCheck(q.quoteCheck) });
});
