// Listing lookup for buyers: "thinking of buying? enter the address" on the
// price guide. Runs the Zillow scraper actor on Apify and keeps the photos
// (floorplan images are often among them) so B&N can price the job before
// the client owns the place.
//
// Config (hosting environment only, never in code, never sent to a browser):
//   APIFY_TOKEN          — the same Apify token the materials pricing uses
//   APIFY_ZILLOW_ACTOR   — default 'X46xKaa20oUA1fRiP' (maxcopell/zillow-scraper)

const DEFAULT_ACTOR = 'X46xKaa20oUA1fRiP';

export class PropertyError extends Error {
  constructor(message, status = 502) { super(message); this.status = status; }
}

export const zillowActorId = () => String(process.env.APIFY_ZILLOW_ACTOR || DEFAULT_ACTOR).trim().replace('/', '~');

// "240 E 56th St #4B, New York, NY" -> "240 e 56th st 4b new york ny"
export function normalizeAddress(a) {
  return String(a || '').toLowerCase().replace(/[#.,]/g, ' ').replace(/\bapt\b|\bunit\b|\bsuite\b/g, ' ').replace(/\s+/g, ' ').trim();
}

// A Zillow search page for the address. A pasted zillow.com search URL is
// used as-is (only zillow.com, so the endpoint can't be pointed elsewhere).
export function searchUrlFor(input) {
  const v = String(input || '').trim();
  if (/^https:\/\/(www\.)?zillow\.com\//i.test(v)) return v;
  const term = v.replace(/\s+/g, ' ');
  const state = { usersSearchTerm: term, isMapVisible: true, isListVisible: true, filterState: { sort: { value: 'globalrelevanceex' } } };
  return `https://www.zillow.com/homes/${encodeURIComponent(term.replace(/[#]/g, '').replace(/\s+/g, '-'))}_rb/?searchQueryState=${encodeURIComponent(JSON.stringify(state))}`;
}

// Input matching the actor's schema (owner-supplied, Dec 2026).
export function buildZillowInput(input, limit = 5) {
  return { searchUrls: [{ url: searchUrlFor(input) }], extractionMethod: 'PAGINATION_WITH_ZOOM_IN', resultsLimit: limit };
}

const pick = (o, keys) => {
  for (const k of keys) {
    const v = k.split('.').reduce((x, p) => (x == null ? undefined : x[p]), o);
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
};
const num = v => {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const m = String(v).replace(/,/g, '').match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};

function photosOf(raw) {
  const urls = [];
  const add = u => { if (typeof u === 'string' && /^https:\/\//.test(u) && !urls.includes(u)) urls.push(u); };
  for (const p of raw.carouselPhotos || raw.carouselPhotosComposable?.photoData || raw.photos || []) {
    add(typeof p === 'string' ? p : p?.url || p?.mixedSources?.jpeg?.at?.(-1)?.url);
  }
  add(raw.imgSrc); add(raw.image);
  return urls.slice(0, 40);
}

// One scraped listing -> what we store and show.
export function normalizeListing(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const home = raw.hdpData?.homeInfo || {};
  const street = pick(raw, ['addressStreet', 'streetAddress']) || home.streetAddress;
  const address = pick(raw, ['address']) || [street, pick(raw, ['addressCity']) || home.city, pick(raw, ['addressState']) || home.state, pick(raw, ['addressZipcode']) || home.zipcode].filter(Boolean).join(', ');
  if (!address) return null;
  const detail = pick(raw, ['detailUrl', 'url', 'hdpUrl']);
  return {
    zpid: String(pick(raw, ['zpid', 'id']) ?? home.zpid ?? '') || null,
    address: String(address).slice(0, 300),
    price: num(pick(raw, ['unformattedPrice', 'price', 'hdpData.homeInfo.price'])),
    beds: num(pick(raw, ['beds', 'bedrooms', 'hdpData.homeInfo.bedrooms'])),
    baths: num(pick(raw, ['baths', 'bathrooms', 'hdpData.homeInfo.bathrooms'])),
    sqft: num(pick(raw, ['area', 'livingArea', 'hdpData.homeInfo.livingArea'])),
    homeType: pick(raw, ['homeType', 'hdpData.homeInfo.homeType']) || null,
    status: pick(raw, ['statusText', 'statusType', 'homeStatus', 'hdpData.homeInfo.homeStatus']) || null,
    url: detail ? (String(detail).startsWith('http') ? String(detail) : `https://www.zillow.com${detail}`) : null,
    photos: photosOf(raw)
  };
}

// The result whose street number and street words best match what was typed.
export function bestMatch(listings, typed) {
  const want = normalizeAddress(typed).split(' ');
  const houseNo = want.find(w => /^\d/.test(w));
  let best = null; let bestScore = -1;
  for (const l of listings) {
    const have = new Set(normalizeAddress(l.address).split(' '));
    let score = want.filter(w => have.has(w)).length;
    if (houseNo && have.has(houseNo)) score += 5;
    if (score > bestScore) { best = l; bestScore = score; }
  }
  return best && (!houseNo || normalizeAddress(best.address).split(' ').includes(houseNo)) ? best : null;
}

export async function lookupListing(input, fetchImpl = fetch) {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new PropertyError('Address lookup is not connected yet. Add APIFY_TOKEN in the hosting settings.', 503);
  const limit = 5;
  const url = `https://api.apify.com/v2/acts/${encodeURIComponent(zillowActorId())}/run-sync-get-dataset-items?format=json&clean=true&limit=${limit}`;
  let res;
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(buildZillowInput(input, limit)),
      signal: AbortSignal.timeout(240000)
    });
  } catch {
    throw new PropertyError('Could not reach the listing service. Try again in a minute.');
  }
  if (res.status === 401 || res.status === 403) throw new PropertyError('The listing service rejected our token. Check APIFY_TOKEN.', 502);
  if (res.status === 404) throw new PropertyError(`Apify actor "${zillowActorId()}" was not found. Check APIFY_ZILLOW_ACTOR.`, 502);
  if (!res.ok) throw new PropertyError(`Listing lookup failed (${res.status}).`);
  const raw = await res.json().catch(() => []);
  const listings = (Array.isArray(raw) ? raw : []).map(normalizeListing).filter(Boolean);
  return { listing: bestMatch(listings, input), count: listings.length };
}
