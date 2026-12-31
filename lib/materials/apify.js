// Live supplier prices via Apify (Home Depot scraper actor).
//
// Config (set in the hosting environment, never in code):
//   APIFY_TOKEN             — Apify API token (Settings → API & Integrations)
//   APIFY_MATERIALS_ACTOR   — actor id, default 'hyperbach~homedepot-scraper'
//                             ('owner/name' also works; '/' becomes '~').
//
// Uses Apify's synchronous run endpoint, which runs the actor and returns its
// dataset items in one call (up to ~5 minutes). Actor input schemas differ
// between scrapers, so the search term is sent under the common key names;
// unknown keys are ignored by Apify. Output field names also differ, so every
// item goes through normalizeItem().
//
// Pulls are server-side only: the token never reaches a browser.

const DEFAULT_ACTOR = 'hyperbach~homedepot-scraper';

export class MaterialsError extends Error {
  constructor(message, status = 502) { super(message); this.status = status; }
}

export function actorId() {
  return String(process.env.APIFY_MATERIALS_ACTOR || DEFAULT_ACTOR).trim().replace('/', '~');
}

export function buildActorInput({ query, maxItems, zip }) {
  const q = String(query || '').trim();
  const input = {
    search: q, query: q, keyword: q, searchQuery: q, searchTerms: [q], queries: [q],
    maxItems, maxResults: maxItems, limit: maxItems, resultsLimit: maxItems
  };
  if (zip) Object.assign(input, { zip, zipCode: zip, postalCode: zip });
  return input;
}

const first = (o, keys) => {
  for (const k of keys) {
    const v = k.split('.').reduce((x, p) => (x == null ? undefined : x[p]), o);
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
};

export function parsePrice(v) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
  if (typeof v === 'object') return parsePrice(first(v, ['value', 'amount', 'price', 'current']));
  const m = String(v).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  return m ? Math.round(Number(m[0]) * 100) / 100 : null;
}

// One scraped product → the shape we store and show.
export function normalizeItem(raw) {
  const title = first(raw, ['title', 'name', 'productName', 'productLabel', 'identifiers.productLabel', 'description']);
  const price = parsePrice(first(raw, ['price', 'currentPrice', 'salePrice', 'finalPrice', 'pricing.value', 'pricing.price', 'priceValue', 'regularPrice', 'originalPrice']));
  if (!title || price === null) return null;
  const url = first(raw, ['url', 'productUrl', 'link', 'canonicalUrl', 'identifiers.canonicalUrl']);
  return {
    title: String(title).slice(0, 300),
    brand: first(raw, ['brand', 'brandName', 'identifiers.brandName']) || null,
    price,
    unit: first(raw, ['unit', 'unitOfMeasure', 'pricing.unitOfMeasure', 'uom']) || 'each',
    sku: String(first(raw, ['sku', 'itemId', 'storeSkuNumber', 'identifiers.itemId', 'productId', 'id']) ?? '') || null,
    model: first(raw, ['model', 'modelNumber', 'identifiers.modelNumber']) || null,
    url: url ? (String(url).startsWith('http') ? String(url) : `https://www.homedepot.com${url}`) : null,
    image: first(raw, ['image', 'imageUrl', 'thumbnail', 'images.0', 'media.images.0.url']) || null,
    inStock: first(raw, ['inStock', 'availability', 'stockStatus']) ?? null
  };
}

export async function pullPrices({ query, maxItems = 20, zip }, fetchImpl = fetch) {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new MaterialsError('Live pricing is not connected yet. Add APIFY_TOKEN in the hosting settings.', 503);
  const url = `https://api.apify.com/v2/acts/${encodeURIComponent(actorId())}/run-sync-get-dataset-items?format=json&clean=true&limit=${maxItems}`;
  let res;
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(buildActorInput({ query, maxItems, zip })),
      signal: AbortSignal.timeout(280000)
    });
  } catch (e) {
    throw new MaterialsError('Could not reach Apify. Try again in a minute.');
  }
  if (res.status === 401 || res.status === 403) throw new MaterialsError('Apify rejected the API token. Check APIFY_TOKEN.', 502);
  if (res.status === 404) throw new MaterialsError(`Apify actor "${actorId()}" was not found. Check APIFY_MATERIALS_ACTOR.`, 502);
  if (!res.ok) throw new MaterialsError(`Apify run failed (${res.status}). Try a simpler search.`);
  const raw = await res.json().catch(() => []);
  const items = (Array.isArray(raw) ? raw : []).map(normalizeItem).filter(Boolean).slice(0, maxItems);
  return { items, rawCount: Array.isArray(raw) ? raw.length : 0 };
}
