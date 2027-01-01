import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';
const { vendorCriteria } = await import('./vendor.schema.ts');
const { searchPlaces } = await import('../../server/integrations/google/places.ts');
const { geoapifyCategoryFor, searchGeoapifyPlaces, selectBestGeocodeCenter } =
  await import('../../server/integrations/geoapify/places.ts');
const { searchMapplsPlaces } = await import('../../server/integrations/mappls/places.ts');
const { findVendors, mergeVendorListings } = await import('./vendor.service.ts');
const query = { service: '  Flowers &   décor ', area: 'સુરત' };
test('normalises search and keeps user text in a single Maps parameter', () => {
  const criteria = vendorCriteria(query);
  assert.equal(new URL(criteria.maps).searchParams.get('query'), 'Flowers & décor near સુરત');
  for (const service of [' ', ['a', 'b'], 'a'.repeat(101), 'a\nb'])
    assert.equal(vendorCriteria({ ...query, service }), null);
  assert.equal(vendorCriteria({ ...query, extra: '1' }), null);
});
test('membership and verified session required, no network without a key', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw Error();
  });
  const saved = process.env.GOOGLE_PLACES_API_KEY;
  const savedGeo = process.env.GEOAPIFY_API_KEY;
  const savedMappls = process.env.MAPPLS_API_KEY;
  delete process.env.GOOGLE_PLACES_API_KEY;
  delete process.env.GEOAPIFY_API_KEY;
  delete process.env.MAPPLS_API_KEY;
  t.after(() => {
    if (saved !== undefined) process.env.GOOGLE_PLACES_API_KEY = saved;
    if (savedGeo !== undefined) process.env.GEOAPIFY_API_KEY = savedGeo;
    if (savedMappls !== undefined) process.env.MAPPLS_API_KEY = savedMappls;
  });
  for (const account of [{}, { membership: {}, localOnly: true }])
    assert.equal((await findVendors(account, query)).state, 'restricted');
  assert.equal((await findVendors({ membership: {} }, query)).state, 'external');
  assert.equal(fetch.mock.callCount(), 0);
});
test('sanitises listings, keeps optional contact details and builds directions', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      places: [
        {
          id: 'one',
          displayName: { text: 'Studio' },
          internationalPhoneNumber: '+91 1234567890',
          rating: 4.8,
          userRatingCount: 124,
          websiteUri: 'https://example.org',
        },
        {
          id: 'two',
          displayName: { text: 'Florist' },
          websiteUri: 'javascript:alert(1)',
          internationalPhoneNumber: 'invalid',
        },
      ],
    }),
  );
  const [one, two] = await searchPlaces('test', 'mock');
  assert.equal(one.rating, 4.8);
  assert.equal(one.count, 124);
  assert.equal(one.phone, '+91 1234567890');
  assert.equal(new URL(one.directions).searchParams.get('destination_place_id'), 'one');
  assert.equal(two.website, '');
  assert.equal(two.rating, null);
  assert.equal(two.phone, '');
});
test('empty results differ from unavailable or malformed responses', async (t) => {
  let response = Response.json({});
  t.mock.method(globalThis, 'fetch', async () => response);
  assert.deepEqual(await searchPlaces('test', 'mock'), []);
  response = Response.json({ places: 'invalid' });
  await assert.rejects(searchPlaces('test', 'mock'), /Invalid search/);
  response = new Response('private provider details', { status: 503 });
  await assert.rejects(searchPlaces('test', 'mock'), /Vendor search unavailable/);
});
test('geoapify maps wedding categories, sanitises listings, and filters irrelevant catering hits', async (t) => {
  assert.equal(geoapifyCategoryFor('Flowers & décor'), null);
  assert.equal(geoapifyCategoryFor('Florists'), 'commercial.florist');
  assert.equal(geoapifyCategoryFor('Mehendi artists'), null);
  assert.equal(geoapifyCategoryFor('Caterers'), null);
  assert.equal(geoapifyCategoryFor('Bakery & cakes'), 'commercial.food_and_drink.bakery');
  assert.equal(
    geoapifyCategoryFor('Mithai shops'),
    'commercial.food_and_drink.confectionery,commercial.food_and_drink.chocolate',
  );
  assert.equal(geoapifyCategoryFor('Pandit'), null);

  let mode = 'florist';
  t.mock.method(globalThis, 'fetch', async (url) => {
    const href = String(url);
    if (href.includes('text=Surat')) {
      return Response.json({
        features: [{ properties: { lat: 21.1702, lon: 72.8311 } }],
      });
    }
    if (mode === 'caterers') {
      return Response.json({
        features: [
          {
            properties: {
              place_id: 'cat-cafe',
              name: 'iDot Cafe',
              categories: ['catering.cafe'],
              lat: 21.18,
              lon: 72.82,
            },
          },
          {
            properties: {
              place_id: 'cat-bank',
              name: 'Canera Bank',
              lat: 21.18,
              lon: 72.82,
            },
          },
          {
            properties: {
              place_id: 'cat-inst',
              name: 'Institute of Catering Hotel Management',
              lat: 21.18,
              lon: 72.82,
            },
          },
          {
            properties: {
              place_id: 'cat-banquet',
              name: 'Sumul Banquet & Restaurant',
              categories: ['catering.restaurant'],
              lat: 21.19,
              lon: 72.83,
            },
          },
          {
            properties: {
              place_id: 'cat-real-1',
              name: 'Lazeez Caterers',
              categories: ['catering'],
              lat: 21.2,
              lon: 72.84,
            },
          },
          {
            properties: {
              place_id: 'cat-real-dup',
              name: 'Lazeez Caterers',
              categories: ['catering'],
              lat: 21.201,
              lon: 72.841,
            },
          },
        ],
      });
    }
    return Response.json({
      features: [
        {
          properties: {
            place_id: 'geo-1',
            name: 'Surat Florals',
            formatted: 'Surat Florals, Athwa, Surat',
            lat: 21.18,
            lon: 72.82,
            contact: { phone: '+91 9876543210', website: 'https://suratflorals.example' },
          },
        },
        {
          properties: {
            place_id: 'geo-2',
            address_line1: 'Corner Flowers',
            website: 'javascript:alert(1)',
            phone: 'bad!',
          },
        },
      ],
    });
  });

  const [one] = await searchGeoapifyPlaces('Florists', 'Surat', 'mock-key');
  assert.equal(one.name, 'Surat Florals');
  assert.equal(one.phone, '+91 9876543210');
  assert.equal(one.website, 'https://suratflorals.example/');
  assert.equal(one.rating, null);
  assert.equal(one.attributions[0].label, '© OpenStreetMap contributors');

  // Catering excludes cafes, banks, and institutes, deduplicates, and ranks real caterers first.
  mode = 'caterers';
  const caterers = await searchGeoapifyPlaces('Caterers', 'Surat', 'mock-key');
  assert.deepEqual(
    caterers.map((c) => c.name),
    ['Lazeez Caterers', 'Sumul Banquet & Restaurant'],
  );

  // Text fallback allows address_line1 when name is absent and still strips unsafe links/phones.
  mode = 'fallback';
  const fallbackResults = await searchGeoapifyPlaces('Pandit', 'Surat', 'mock-key');
  assert.equal(fallbackResults.length, 2);
  assert.equal(fallbackResults[1].name, 'Corner Flowers');
  assert.equal(fallbackResults[1].website, '');
  assert.equal(fallbackResults[1].phone, '');
});

test('selectBestGeocodeCenter resolves ambiguous city names worldwide', () => {
  const candidates = [
    {
      properties: {
        formatted: 'Delhi, LA, United States of America',
        country: 'United States',
        country_code: 'us',
        state: 'Louisiana',
        city: 'Delhi',
        result_type: 'city',
        rank: { importance: 0.45 },
        lat: 32.4576,
        lon: -91.4932,
      },
    },
    {
      properties: {
        formatted: 'Delhi, India',
        country: 'India',
        country_code: 'in',
        state: 'Delhi',
        city: 'Delhi',
        result_type: 'city',
        rank: { importance: 0.72 },
        lat: 28.6139,
        lon: 77.209,
      },
    },
  ];
  assert.equal(selectBestGeocodeCenter(candidates, 'Delhi, India')?.countryCode, 'in');
  assert.equal(selectBestGeocodeCenter(candidates, 'Delhi, LA, USA')?.countryCode, 'us');
});

test('mergeVendorListings deduplicates across providers and keeps richest contact info', () => {
  const merged = mergeVendorListings([
    [
      {
        id: 'mappls:1',
        name: 'Westside',
        address: 'Race Course Road, Vadodara',
        attributions: [{ label: 'Data by Mappls', href: 'https://www.mappls.com/' }],
        directions: 'https://www.google.com/maps/dir/?api=1&destination=22.3,73.1',
        website: 'https://www.westside.com/',
        phone: '+91 265 1234567',
        rating: null,
        count: null,
      },
    ],
    [
      {
        id: 'geo:1',
        name: 'Westside',
        address: 'Race Course Road, Saiyed Vasna, Vadodara - 390023, Gujarat, India',
        attributions: [
          {
            label: '© OpenStreetMap contributors',
            href: 'https://www.openstreetmap.org/copyright',
          },
        ],
        directions: 'https://www.google.com/maps/dir/?api=1&destination=22.3,73.1',
        website: '',
        phone: '',
        rating: null,
        count: null,
      },
    ],
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].phone, '+91 265 1234567');
  assert.equal(merged[0].website, 'https://www.westside.com/');
  assert.equal(
    merged[0].address,
    'Race Course Road, Saiyed Vasna, Vadodara - 390023, Gujarat, India',
  );
  assert.equal(merged[0].attributions.length, 2);
});

test('Mappls adapter uses Static Key, enforces radius/category filters, and skips non-India', async (t) => {
  const skipped = await searchMapplsPlaces('Caterers', 'London, UK', 'mock-static-key', {
    lat: 51.5072,
    lon: -0.1276,
    countryCode: 'gb',
  });
  assert.deepEqual(skipped, []);

  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      suggestedLocations: [
        {
          eLoc: 'ABC123',
          placeName: 'Aayat Collection',
          placeAddress: 'Kothiyapura, Tandalja, Vadodara, Gujarat 390012',
          type: 'POI',
          keywords: ['RTSCLT'],
          distance: 220,
        },
        {
          eLoc: 'FAR999',
          placeName: 'Other City Shop',
          placeAddress: 'Mumbai, Maharashtra',
          type: 'POI',
          keywords: ['RTSCLT'],
          distance: 420000,
        },
        {
          eLoc: 'LAUN1',
          placeName: 'New Bright Laundry',
          placeAddress: 'Tandalja, Vadodara',
          type: 'POI',
          keywords: ['RTSDRY'],
          distance: 180,
        },
        {
          eLoc: 'CITY1',
          placeName: 'Vadodara',
          placeAddress: 'Gujarat',
          type: 'CITY',
        },
      ],
    }),
  );

  const mappls = await searchMapplsPlaces('Clothes', 'Tandalja, Vadodara', 'mock-static-key', {
    lat: 22.2867,
    lon: 73.1499,
    countryCode: 'in',
  });
  assert.equal(mappls.length, 1);
  assert.equal(mappls[0].name, 'Aayat Collection');
});
