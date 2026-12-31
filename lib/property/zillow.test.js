import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeListing, bestMatch, buildZillowInput, searchUrlFor, normalizeAddress, lookupListing } from './zillow.js';

const sample = {
  zpid: '2071234', address: '240 E 56th St APT 4B, New York, NY 10022', unformattedPrice: 895000, beds: 2, baths: 1, area: 950,
  detailUrl: '/homedetails/240-E-56th-St-APT-4B/2071234_zpid/', statusText: 'Co-op for sale',
  carouselPhotos: [{ url: 'https://photos.zillowstatic.com/a.jpg' }, { url: 'https://photos.zillowstatic.com/plan.jpg' }], imgSrc: 'https://photos.zillowstatic.com/a.jpg'
};

test('normalizes a Zillow search result', () => {
  const l = normalizeListing(sample);
  assert.equal(l.price, 895000);
  assert.equal(l.sqft, 950);
  assert.equal(l.url, 'https://www.zillow.com/homedetails/240-E-56th-St-APT-4B/2071234_zpid/');
  assert.deepEqual(l.photos, ['https://photos.zillowstatic.com/a.jpg', 'https://photos.zillowstatic.com/plan.jpg']);
});

test('builds the street address from split fields', () => {
  const l = normalizeListing({ addressStreet: '3215 Arlington Ave #3H', addressCity: 'Bronx', addressState: 'NY', addressZipcode: '10463', price: '$415,000' });
  assert.equal(l.address, '3215 Arlington Ave #3H, Bronx, NY, 10463');
  assert.equal(l.price, 415000);
});

test('best match requires the house number', () => {
  const a = normalizeListing(sample);
  const b = normalizeListing({ ...sample, zpid: '9', address: '250 E 56th St APT 4B, New York, NY' });
  assert.equal(bestMatch([b, a], '240 East 56th St #4B').zpid, '2071234');
  assert.equal(bestMatch([b], '240 E 56th St'), null);
});

test('input matches the actor schema and only Zillow URLs pass through', () => {
  const inp = buildZillowInput('240 E 56th St #4B, New York, NY', 5);
  assert.equal(inp.extractionMethod, 'PAGINATION_WITH_ZOOM_IN');
  assert.equal(inp.resultsLimit, 5);
  assert.match(inp.searchUrls[0].url, /^https:\/\/www\.zillow\.com\/homes\//);
  assert.equal(searchUrlFor('https://www.zillow.com/homes/for_sale/x'), 'https://www.zillow.com/homes/for_sale/x');
  assert.match(searchUrlFor('https://evil.example.com/'), /^https:\/\/www\.zillow\.com\//);
  assert.equal(normalizeAddress('240 E. 56th St, Apt #4B'), '240 e 56th st 4b');
});

test('lookup sends the token as a header, never in the URL', async () => {
  process.env.APIFY_TOKEN = 'tok';
  let seen;
  const fake = async (url, opts) => { seen = { url, opts }; return { ok: true, status: 200, json: async () => [sample] }; };
  const out = await lookupListing('240 E 56th St #4B', fake);
  assert.equal(out.listing.zpid, '2071234');
  assert.ok(!seen.url.includes('tok'));
  assert.equal(seen.opts.headers.Authorization, 'Bearer tok');
  delete process.env.APIFY_TOKEN;
});
