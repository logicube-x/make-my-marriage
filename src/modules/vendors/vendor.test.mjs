import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';
const { vendorCriteria } = await import('./vendor.schema.ts');
const { searchPlaces } = await import('../../server/integrations/google/places.ts');
const { findVendors } = await import('./vendor.service.ts');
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
  delete process.env.GOOGLE_PLACES_API_KEY;
  t.after(() => {
    if (saved !== undefined) process.env.GOOGLE_PLACES_API_KEY = saved;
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
