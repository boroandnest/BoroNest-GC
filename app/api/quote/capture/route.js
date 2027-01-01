import { v4 as uuid } from 'uuid';
import { getCollection } from '@/lib/mongo';
import { route, json, readJson, str, HttpError } from '@/lib/api';
import { rateLimit } from '@/lib/auth';
import { serverDerivedIp } from '@/lib/request-ip';
import { getCardByVersion } from '@/lib/quote/store';
import { calculate, serializeQuote, QuoteError } from '@/lib/quote/calculate';
import { projectPublic, projectStaff } from '@/lib/quote/project';
import { readQuoteInput, InputError } from '@/lib/quote/input';
import { routeCta } from '@/lib/quote/cta';
import { generatePublicRef } from '@/lib/quote/ref';
import { readQuoteExtras } from '@/lib/quote/layouts';
import { sameCustomerFilter, customerAllowance, normEmail, normPhone, defaultFollowUp } from '@/lib/quote/customer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LEASE_STATUSES = ['not_looking', 'touring', 'loi', 'signed'];

// PUBLIC. Step 3 of the progressive disclosure: "save this quote / send me
// the breakdown." Recomputes from the raw inputs against the EXACT card
// version the prospect saw (lib/quote/store.js's getCardByVersion) — never
// trusts a client-supplied result, and never silently re-prices against
// whatever happens to be published now if a new version went live in the gap.
export const POST = route(async ({ request }) => {
  if (!rateLimit(`quote-capture:${serverDerivedIp(request)}`, 5, 3600000)) {
    throw new HttpError(429, 'Too many requests. Please call or email us directly.');
  }
  const body = await readJson(request);
  let input;
  try {
    input = readQuoteInput(body);
  } catch (e) {
    if (e instanceof InputError) throw new HttpError(422, e.message);
    throw e;
  }
  if (!body.rateCardVersion) throw new HttpError(422, 'Missing rate card version');
  const card = await getCardByVersion(body.rateCardVersion);

  const contactName = str(body.contactName, 200);
  const contactEmail = str(body.contactEmail, 200);
  const contactPhone = str(body.contactPhone, 40);
  if (!contactName || (!contactEmail && !contactPhone)) {
    throw new HttpError(422, 'Name and an email or phone are required');
  }
  const leaseStatus = LEASE_STATUSES.includes(body.leaseStatus) ? body.leaseStatus : null;
  const extras = readQuoteExtras(body);

  // Files uploaded on the price guide in the last day and not yet claimed by
  // another quote. Ids the prospect didn't upload just don't match.
  const files = await getCollection('files');
  const since = new Date(Date.now() - 24 * 3600000);
  const found = extras.attachmentIds.length
    ? await files.find({ id: { $in: extras.attachmentIds }, kind: 'quote_attachment', quoteId: null, uploadedAt: { $gte: since } })
        .project({ _id: 0, id: 1, purpose: 1, filename: 1, size: 1, type: 1 }).toArray()
    : [];

  // Per customer (same email or phone, across every quote they've saved):
  // at most 2 floorplans, and the first rendering request is free with a
  // phone consultation. Floorplans past the limit are dropped, not stored.
  const quotesCol = await getCollection('rate_quotes');
  const sameCustomer = sameCustomerFilter({ email: contactEmail, phone: contactPhone });
  const previous = sameCustomer
    ? await quotesCol.find(sameCustomer, { projection: { _id: 0, attachments: 1, rendering: 1 } }).limit(50).toArray()
    : [];
  const allowance = customerAllowance(previous);
  let seenPlans = 0;
  const attachments = found.filter(a => a.purpose !== 'floorplan' || seenPlans++ < allowance.floorplansLeft);
  const keptPlans = attachments.filter(a => a.purpose === 'floorplan').length;
  const droppedPlans = found.filter(a => a.purpose === 'floorplan').length - keptPlans;
  // A listing the buyer looked up on the price guide, kept on the quote so
  // staff can price from its photos and floorplan.
  const lookupId = typeof body.propertyLookupId === 'string' && /^[0-9a-f-]{36}$/i.test(body.propertyLookupId) ? body.propertyLookupId : null;
  const lookup = lookupId ? await (await getCollection('property_lookups')).findOne({ id: lookupId }, { projection: { _id: 0 } }) : null;
  const property = lookup ? { lookupId, typedAddress: lookup.address, listing: lookup.listing || null, usePhotos: body.usePropertyPhotos !== false } : null;
  const holdingCompetingBid = !!body.holdingCompetingBid || attachments.some(a => a.purpose === 'competing_quote');

  let result;
  try {
    result = calculate(input, card);
  } catch (e) {
    if (e instanceof QuoteError) throw new HttpError(422, e.message);
    throw e;
  }
  const cta = routeCta({ result, holdingCompetingBid, multiUnit: !!body.multiUnit });

  const doc = {
    id: uuid(),
    publicRef: await generatePublicRef(),
    rateCardVersion: card.version,
    conceptKey: input.conceptKey, sqft: input.sqft, borough: input.borough, condition: input.condition,
    floors: input.floors ?? null,
    serviceTierKey: input.serviceTierKey ?? null,
    flags: { cooking: input.cooking, afterHours: input.afterHours, existingHood: input.existingHood, existingGrease: input.existingGrease, existingExhaust: input.existingExhaust },
    model: result.model,
    // Full internal detail (trade splits, Model B structure) kept for staff
    // review; the response below sends the prospect only the public cut.
    result: projectStaff(serializeQuote(result)),
    contactName, contactEmail: contactEmail || null, contactPhone: contactPhone || null,
    customerEmail: normEmail(contactEmail), customerPhone: normPhone(contactPhone),
    company: str(body.company, 200) || null,
    leaseStatus, targetOpen: str(body.targetOpen, 20) || null,
    source: str(body.source, 60) || 'organic',
    cta, holdingCompetingBid, multiUnit: !!body.multiUnit,
    layoutKey: extras.layoutKey, buildingEra: extras.buildingEra,
    property,
    attachments: attachments.map(a => ({ id: a.id, purpose: a.purpose, filename: a.filename, size: a.size, type: a.type })),
    wantsComparison: extras.wantsComparison || attachments.some(a => a.purpose === 'competing_quote'),
    rendering: extras.wantsRendering
      ? { requested: true, notes: extras.renderingNotes, status: 'requested', free: allowance.freeRendering, consultation: allowance.freeRendering }
      : null,
    status: 'captured',
    // Staff follow up on every saved quote; the inbox sorts by this date.
    // A custom-call request is due today; everything else next business day.
    callRequested: body.wantsCall === true,
    followUpAt: body.wantsCall === true ? new Date() : defaultFollowUp(), followUps: [],
    projectId: null,
    createdAt: new Date(), updatedAt: null
  };

  try {
    await quotesCol.insertOne(doc);
  } catch (e) {
    if (e.code === 121) throw new HttpError(422, 'Could not save: missing required fields');
    throw e;
  }

  if (droppedPlans > 0) {
    // Unclaimed extras are never processed; mark them so they can be purged.
    const kept = new Set(attachments.map(a => a.id));
    await files.updateMany({ id: { $in: found.filter(a => !kept.has(a.id)).map(a => a.id) }, quoteId: null }, { $set: { overLimit: true } });
  }
  if (attachments.length) {
    await files.updateMany({ id: { $in: attachments.map(a => a.id) }, quoteId: null }, { $set: { quoteId: doc.id } });
  }

  return json({
    publicRef: doc.publicRef, cta, result: projectPublic(serializeQuote(result)),
    attachments: doc.attachments.map(a => ({ purpose: a.purpose, filename: a.filename })),
    rendering: doc.rendering ? { free: doc.rendering.free, consultation: doc.rendering.consultation } : null,
    layoutKey: doc.layoutKey, buildingEra: doc.buildingEra, callRequested: doc.callRequested,
    property: property ? { address: property.listing?.address || property.typedAddress, photos: property.listing?.photos?.length || 0, usePhotos: property.usePhotos } : null,
    floorplansDropped: droppedPlans, floorplansLeft: Math.max(0, allowance.floorplansLeft - keptPlans)
  }, 201);
});
