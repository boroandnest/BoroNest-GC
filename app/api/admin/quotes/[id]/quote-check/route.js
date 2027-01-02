import crypto from 'crypto';
import { getCollection } from '@/lib/mongo';
import { route, json, readJson, requireStaff, HttpError } from '@/lib/api';
import { readQuoteCheck } from '@/lib/quote/quote-check';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Staff: save a homeowner's Quote Check (their bids vs ours). `share: true`
// creates the private link the first time; `revoke: true` kills it.
export const PUT = route(async ({ request, params, user }) => {
  requireStaff(user);
  const body = await readJson(request);
  const quotes = await getCollection('rate_quotes');
  const q = await quotes.findOne({ id: params.id });
  if (!q) throw new HttpError(404, 'Quote not found');
  const qc = readQuoteCheck(body);
  let token = q.quoteCheck?.shareToken || null;
  if (body.revoke) token = null;
  else if (body.share && !token) token = crypto.randomBytes(24).toString('base64url');
  const quoteCheck = { ...qc, shareToken: token, sharedAt: token ? (q.quoteCheck?.sharedAt || new Date()) : null, updatedAt: new Date(), updatedBy: user.name || user.email };
  await quotes.updateOne({ id: q.id }, { $set: { quoteCheck, wantsComparison: true } });
  return json({ quote: await quotes.findOne({ id: q.id }, { projection: { _id: 0 } }) });
});
