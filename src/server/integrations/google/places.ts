import 'server-only';

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function website(value: unknown) {
  try {
    const url = new URL(text(value));
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password)
      return url.href;
  } catch {
    /* Omit invalid provider links. */
  }
  return '';
}

function listing(value: unknown) {
  const place = record(value);
  const id = text(place.id);
  const name = text(record(place.displayName).text);
  if (!id || !name) return null;
  const address = text(place.formattedAddress);
  const phone = text(place.internationalPhoneNumber);
  const rating = place.rating;
  const count = place.userRatingCount;
  const directions = new URL('https://www.google.com/maps/dir/');
  directions.searchParams.set('api', '1');
  directions.searchParams.set('destination', [name, address].filter(Boolean).join(', '));
  directions.searchParams.set('destination_place_id', id);
  const attributions = Array.isArray(place.attributions)
    ? place.attributions
        .map((item) => {
          const source = record(item);
          return { label: text(source.provider), href: website(source.providerUri) };
        })
        .filter((item) => item.label)
    : [];
  return {
    id,
    name,
    address,
    attributions,
    directions: directions.href,
    website: website(place.websiteUri),
    phone: /^\+?[\d ()-]{5,32}$/.test(phone) ? phone : '',
    rating: typeof rating === 'number' && rating >= 1 && rating <= 5 ? rating : null,
    count: typeof count === 'number' && Number.isSafeInteger(count) && count > 0 ? count : null,
  };
}

export async function searchPlaces(textQuery: string, key: string) {
  const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask':
        'places.id,places.displayName,places.formattedAddress,places.internationalPhoneNumber,places.websiteUri,places.rating,places.userRatingCount,places.attributions',
    },
    body: JSON.stringify({ textQuery, pageSize: 10 }),
  });
  if (!response.ok) throw new Error('Vendor search unavailable');
  const body: unknown = await response.json();
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new Error('Invalid search result');
  const places = record(body).places;
  if (places === undefined) return [];
  if (!Array.isArray(places)) throw new Error('Invalid search result');
  const results = places.map(listing).filter((place) => place !== null);
  if (places.length && !results.length) throw new Error('Invalid listing');
  return results;
}
