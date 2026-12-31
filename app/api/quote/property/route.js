import { v4 as uuid } from 'uuid';
import { getCollection } from '@/lib/mongo';
import { route, json, readJson, str, HttpError } from '@/lib/api';
import { rateLimit } from '@/lib/auth';
import { serverDerivedIp } from '@/lib/request-ip';
import { lookupListing, normalizeAddress, PropertyError } from '@/lib/property/zillow';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const CACHE_DAYS = 14;

// PUBLIC. A buyer types the address of a place they're considering; we find
// the listing (photos, often including the floorplan) so B&N can price the
// renovation. Each lookup costs an Apify run, so: answers are cached by
// address for 14 days, and each connection gets 3 fresh lookups a day.
export const POST = route(async ({ request }) => {
  const body = await readJson(request);
  const address = str(body.address, 300);
  if (address.length < 6 || !/\d/.test(address)) throw new HttpError(422, 'Enter the street address, including the building number');
  const key = normalizeAddress(address);
  const col = await getCollection('property_lookups');

  const cached = await col.findOne({ key, createdAt: { $gte: new Date(Date.now() - CACHE_DAYS * 86400000) } }, { projection: { _id: 0 } });
  if (cached) return json({ id: cached.id, listing: cached.listing, cached: true });

  if (!rateLimit(`quote-property:${serverDerivedIp(request)}`, 3, 24 * 3600000)) {
    throw new HttpError(429, 'You have looked up 3 addresses today. Upload the listing photos or floorplan instead, or try again tomorrow.');
  }
  let out;
  try {
    out = await lookupListing(address);
  } catch (e) {
    if (e instanceof PropertyError) throw new HttpError(e.status, e.message);
    throw e;
  }
  const doc = { id: uuid(), key, address, listing: out.listing, resultCount: out.count, createdAt: new Date() };
  await col.insertOne(doc);
  return json({ id: doc.id, listing: doc.listing, cached: false }, 201);
});
