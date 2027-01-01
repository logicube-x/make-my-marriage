import 'server-only';
import type { VendorListing } from '@/modules/vendors/vendor.types';
import type { GeoCenter } from '@/server/integrations/geoapify/places';

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

const EXCLUDED_KEYWORDS = new Set(['PLPHIN', 'PLPMSQ', 'PLPCHR', 'MKTMAN', 'PTOBPO', 'HLTHSP']);

const MAX_RADIUS_METERS = 25000;
const MAX_RESULTS = 25;

/**
 * Verified Mappls category codes discovered from live Indian POI responses.
 */
export function mapplsCategoryFor(service: string): string | null {
  const s = service.toLowerCase();
  if (/cloth|garment|wear|lehenga|sherwani|saree|boutique|tailor|dress|fashion/.test(s)) {
    return 'RTSCLT';
  }
  if (/cater|decor|décor|mandap|tent|lighting|stage|event|dj|band|sound|music/.test(s)) {
    return 'RTSEVT';
  }
  if (/venue|hall|banquet|resort|lawn|palace|party plot|farm ?house|wadi|marriage/.test(s)) {
    return 'COMBAN';
  }
  if (/photo|video|cinema|candid|studio/.test(s)) return 'RTSSTU';
  if (/flower|florist|garland|bouquet|pushp|phool/.test(s)) return 'RTSFLR';
  if (/makeup|bridal|salon|parlour|parlor|beauty|spa|hair/.test(s)) return 'RTSSLN';
  if (/jewel|gold|diamond/.test(s)) return 'RTSJWL';
  if (/sweet|mithai|halwai|farsan|confection/.test(s)) return 'FODSWT';
  if (/cake|baker|pastry/.test(s)) return 'FODBAK';
  if (/card|invite|print/.test(s)) return 'RTSPRN';
  return null;
}

interface MapplsCandidate {
  listing: VendorListing;
  distance: number;
  score: number;
  dedupeKey: string;
}

function normalizeName(value: string) {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function isRelevantMapplsPoi(
  name: string,
  keywords: string[],
  service: string,
  categoryCode: string | null,
): boolean {
  const s = service.toLowerCase();
  const upperKeywords = keywords.map((k) => k.toUpperCase());
  if (upperKeywords.some((k) => EXCLUDED_KEYWORDS.has(k))) return false;

  if (/cater/.test(s)) {
    if (/\b(cafe|coffee|bakery|pizza|burger|dj|band|sound|photo|films|stories)\b/i.test(name)) {
      return false;
    }
    return /\bcater(er|ers|ing)?\b|bhojan|rasoi|halwai|kitchen|tiffin|banquet/i.test(name);
  }
  if (/decor|décor|mandap|tent/.test(s)) {
    if (
      /\b(laminate|veneer|plywood|tile|hardware|paint|furniture|caterer|caterers|dj|band)\b/i.test(
        name,
      )
    ) {
      return false;
    }
    return /decor|mandap|faraskhana|tent|event|flower|floral|stage|light/i.test(name);
  }
  if (/dj|band|music|sound/.test(s)) {
    return /\b(dj|band|sound|music|audio|orchestra|dhol|event|entertainment)\b/i.test(name);
  }
  if (/flower|florist|garland|bouquet/.test(s)) {
    if (/\b(flour|atta|mill|chakki|bakery)\b/i.test(name)) return false;
    return (
      upperKeywords.includes('RTSFLR') || /flower|florist|pushp|phool|garland|bouquet/i.test(name)
    );
  }
  if (/cloth|garment|wear|lehenga|sherwani|saree|boutique|tailor/.test(s)) {
    if (
      upperKeywords.includes('RTSDRY') ||
      /\b(laundry|dry clean|cafe|coffee|hospital|school)\b/i.test(name)
    ) {
      return false;
    }
  }
  if (/makeup|bridal|salon|parlour|parlor|beauty|spa|hair/.test(s)) {
    if (/\b(furniture|furnitures|equipment|supply|supplies|wholesale)\b/i.test(name)) return false;
  }
  if (/mehendi|mehndi|henna/.test(s)) {
    if (/\b(jewel|jeweller|jewellers|temple|mandir|market|restaurant|cafe|road)\b/i.test(name)) {
      return false;
    }
    return /mehendi|mehndi|henna/i.test(name);
  }
  if (/photo|video|cinema|candid/.test(s)) {
    if (/\b(passport|visa|lamination|xerox|photocopy)\b/i.test(name)) return false;
  }
  if (/sweet|mithai|halwai/.test(s)) {
    if (/\b(ice cream|cafe|coffee|pizza|burger)\b/i.test(name)) return false;
  }
  if (/venue|hall|banquet|resort|lawn|palace|party plot|wadi|marriage/.test(s)) {
    if (/\b(museum|college|school|university|hospital|court|police|library)\b/i.test(name)) {
      return false;
    }
  }
  if (categoryCode === 'RTSEVT' && upperKeywords.length > 0 && !upperKeywords.includes('RTSEVT')) {
    return false;
  }
  return true;
}

function scoreMapplsPoi(
  name: string,
  keywords: string[],
  service: string,
  categoryCode: string | null,
  area: string,
  address: string,
): number {
  const n = name.toLowerCase();
  const s = service.toLowerCase();
  const a = address.toLowerCase();
  const upperKeywords = keywords.map((k) => k.toUpperCase());
  let score = 0;

  if (categoryCode && upperKeywords.includes(categoryCode)) score += 35;
  if (/cater/.test(s) && /\bcater(er|ers|ing)?\b/i.test(name)) score += 50;
  if (/makeup|bridal/.test(s) && /makeup|bridal|makeover/i.test(n)) score += 50;
  if (/decor|décor|mandap/.test(s) && /decor|mandap|faraskhana|tent|event/i.test(n)) score += 45;
  if (/photo|video|cinema/.test(s) && /wedding|photography|photographer|cinema|film/i.test(n)) {
    score += 45;
  }
  if (
    /venue|banquet|hall|party plot/.test(s) &&
    /banquet|marriage|party|wadi|mahal|palace|hall/i.test(n)
  ) {
    score += 45;
  }
  if (/flower|florist/.test(s) && /flower|florist|pushp|phool/i.test(n)) score += 40;
  if (/sweet|mithai/.test(s) && /sweet|mithai|halwai|farsan/i.test(n)) score += 40;

  // Strongly boost matches explicitly located inside the requested suburb/locality (e.g. Tandalja).
  const areaTokens = normalizeName(area)
    .split(/\s+/)
    .filter((token) => token.length >= 3);
  for (const token of areaTokens) {
    if (a.includes(token)) score += 20;
  }
  return score;
}

async function fetchMapplsJson(url: URL): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 204) return {};
  if (!response.ok) throw new Error('Mappls search unavailable');
  const raw = await response.text();
  if (!raw.trim()) return {};
  const body: unknown = JSON.parse(raw);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Invalid Mappls search result');
  }
  return record(body);
}

/**
 * Search Indian local wedding vendors via Mappls (MapmyIndia) using a Static Key
 * on `search.mappls.com`. Automatically skips non-India locations so Geoapify handles
 * international searches cleanly. Never logs the API key or raw request URLs.
 */
export async function searchMapplsPlaces(
  service: string,
  area: string,
  apiKey: string,
  center?: GeoCenter | null,
): Promise<VendorListing[]> {
  // Mappls is India-only; skip cleanly for international locations.
  if (center && center.countryCode && center.countryCode !== 'in') {
    return [];
  }

  const categoryCode = mapplsCategoryFor(service);
  const urls: URL[] = [];
  const hasCenter = Boolean(
    center && typeof center.lat === 'number' && typeof center.lon === 'number',
  );

  if (hasCenter && center) {
    const refLocation = `${center.lat},${center.lon}`;
    const isSuburb = area.includes(',');
    const radius = isSuburb ? '8000' : '15000';

    if (categoryCode) {
      for (const page of ['1', '2']) {
        const nearbyUrl = new URL('https://search.mappls.com/search/places/nearby/json');
        nearbyUrl.searchParams.set('keywords', categoryCode);
        nearbyUrl.searchParams.set('refLocation', refLocation);
        nearbyUrl.searchParams.set('radius', radius);
        nearbyUrl.searchParams.set('page', page);
        nearbyUrl.searchParams.set('access_token', apiKey);
        urls.push(nearbyUrl);
      }
    }

    // For caterers, also query Mappls nearby keyword search directly so caterers aren't crowded
    // out by DJs/decorators sharing RTSEVT.
    if (/cater/i.test(service)) {
      const caterUrl = new URL('https://search.mappls.com/search/places/nearby/json');
      caterUrl.searchParams.set('keywords', 'caterers');
      caterUrl.searchParams.set('refLocation', refLocation);
      caterUrl.searchParams.set('radius', '15000');
      caterUrl.searchParams.set('access_token', apiKey);
      urls.push(caterUrl);
    }

    const suggestUrl = new URL('https://search.mappls.com/search/places/autosuggest/json');
    suggestUrl.searchParams.set('query', service);
    suggestUrl.searchParams.set('location', refLocation);
    suggestUrl.searchParams.set('access_token', apiKey);
    urls.push(suggestUrl);
  } else {
    const suggestUrl = new URL('https://search.mappls.com/search/places/autosuggest/json');
    suggestUrl.searchParams.set('query', `${service} in ${area}`);
    suggestUrl.searchParams.set('access_token', apiKey);
    urls.push(suggestUrl);
  }

  const settled = await Promise.allSettled(urls.map((url) => fetchMapplsJson(url)));
  if (!settled.some((r) => r.status === 'fulfilled')) {
    throw new Error('Mappls search unavailable');
  }

  const byKey = new Map<string, MapplsCandidate>();
  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    const list = res.value.suggestedLocations;
    if (!Array.isArray(list)) continue;

    for (const item of list) {
      const r = record(item);
      const eLoc = text(r.eLoc);
      const name = text(r.placeName);
      const address = text(r.placeAddress);
      const type = text(r.type).toUpperCase();
      const distance = typeof r.distance === 'number' ? r.distance : Number.POSITIVE_INFINITY;
      const keywords = Array.isArray(r.keywords)
        ? r.keywords.filter((k): k is string => typeof k === 'string')
        : [];

      if (!eLoc || !name || (type && type !== 'POI')) continue;
      // Enforce local radius when we have coordinates so cross-state matches never leak in.
      if (hasCenter && Number.isFinite(distance) && distance > MAX_RADIUS_METERS) continue;
      if (!isRelevantMapplsPoi(name, keywords, service, categoryCode)) continue;

      const directions = new URL('https://www.google.com/maps/dir/');
      directions.searchParams.set('api', '1');
      directions.searchParams.set('destination', [name, address].filter(Boolean).join(', '));

      const score = scoreMapplsPoi(name, keywords, service, categoryCode, area, address);
      const dedupeKey = `${normalizeName(name)}|${normalizeName(address).split(' ').slice(0, 3).join(' ')}`;

      const existing = byKey.get(dedupeKey);
      if (
        !existing ||
        score > existing.score ||
        (score === existing.score && distance < existing.distance)
      ) {
        byKey.set(dedupeKey, {
          listing: {
            id: `mappls:${eLoc}`,
            name,
            address,
            attributions: [{ label: 'Data by Mappls', href: 'https://www.mappls.com/' }],
            directions: directions.href,
            website: '',
            phone: '',
            rating: null,
            count: null,
          },
          distance,
          score,
          dedupeKey,
        });
      }
    }
  }

  return [...byKey.values()]
    .sort((a, b) => b.score - a.score || a.distance - b.distance)
    .slice(0, MAX_RESULTS)
    .map((entry) => entry.listing);
}
