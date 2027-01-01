import 'server-only';

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function safeWebsite(value: unknown) {
  try {
    const url = new URL(text(value));
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    /* Omit invalid provider URLs. */
  }
  return '';
}

const NON_VENDOR_RESULT_TYPES = new Set([
  'city',
  'state',
  'country',
  'county',
  'postcode',
  'suburb',
  'district',
  'neighbourhood',
  'street',
]);

const GENERIC_EXCLUSION_RE =
  /\b(indian oil|hpcl|bpcl|petrol|fuel|gas station|atm|canera bank|canara bank|hdfc|icici|sbi|chsl?|society road|flyover|bus stop|railway|metro station)\b/i;

const ROAD_LIKE_RE =
  /\b(avenue|ave|drive|road|rd|street|st|lane|close|blvd|boulevard|highway|parkway|way)\b/i;

const CATERING_EXCLUSION_RE =
  /\b(cafe|coffee|espresso|tea house|chai|bakery|pizza|burger|subway|kfc|mcdonald|domino|ice cream|khaman|dhosa|dosa|institute|college|school|university|academy|hostel|mess|canteen|linen|glass|mirror|supply|supplies|equipment|rental|wholesale)\b/i;

const DECOR_EXCLUSION_RE =
  /\b(laminate|veneer|plywood|tile|tiles|marble|granite|hardware|paint|paints|sanitary|bathroom|kitchen|mattress|timber|glass works|interior|furniture|dulux|wallpaper|decorator centre|decorator centres|decorators merchant|decorators merchants|merchant|merchants|brewers|candles|homebase|b&q|wickes|screwfix|toolstation|sherwin|benjamin moore)\b/i;

const MEHENDI_EXCLUSION_RE =
  /\b(jewel|jeweller|jewellers|jewelry|jewellery|restaurant|cafe|grill|bakery|grocery|spice|road|street)\b/i;

const VENUE_EXCLUSION_RE =
  /\b(museum|seminar|lecture|library|college|school|university|hospital|clinic|court|town hall|city hall|council|police|fire station)\b/i;

const PHOTO_EXCLUSION_RE =
  /\b(passport|visa|id photo|photo booth|kiosk|cvs|walgreens|boots|copy|xerox|print shop)\b/i;

const MAX_RESULTS = 20;

export interface GeoapifyVendorListing {
  id: string;
  name: string;
  address: string;
  attributions: { label: string; href: string }[];
  directions: string;
  website: string;
  phone: string;
  rating: number | null;
  count: number | null;
}

interface CandidateListing {
  listing: GeoapifyVendorListing;
  score: number;
  dedupeKey: string;
}

/**
 * Map common Indian wedding vendor queries to verified Geoapify v2 Places categories.
 * Returns null for queries where generic categories are noisy (e.g. caterers, decorators,
 * mehendi, photographers) so we use targeted name/text search instead of dumping cafes or shops.
 */
export function geoapifyCategoryFor(service: string): string | null {
  const s = service.toLowerCase();
  if (/cater|rasoi|halwai/.test(s)) return null;
  if (/cake|baker|pastry/.test(s)) return 'commercial.food_and_drink.bakery';
  if (/sweet|mithai|confection/.test(s)) {
    return 'commercial.food_and_drink.confectionery,commercial.food_and_drink.chocolate';
  }
  if (/mehendi|mehndi|henna/.test(s)) return null;
  if (/decor|décor|mandap|tent|lighting|stage/.test(s)) return null;
  if (/venue|hall|banquet|resort|hotel|lawn|palace|party plot|farm ?house/.test(s)) {
    return 'activity.community_center,accommodation.hotel';
  }
  if (/makeup|bridal makeup|salon|parlour|parlor|beauty|spa|hair/.test(s)) {
    return 'service.beauty';
  }
  if (/flower|florist|garland|bouquet/.test(s)) return 'commercial.florist';
  if (/jewel|gold|diamond/.test(s)) return 'commercial.jewelry';
  if (/cloth|wear|lehenga|sherwani|saree|boutique|tailor/.test(s)) return 'commercial.clothing';
  if (/card|invite|print/.test(s)) return 'commercial.stationery,commercial.books';
  if (/music|dj|band|sound/.test(s)) return 'entertainment';
  if (/travel|car|transport|taxi|bus/.test(s)) return 'service.taxi,service.vehicle';
  return null;
}

function normalizeName(value: string) {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function scoreListing(
  name: string,
  address: string,
  categories: string[],
  service: string,
  baseScore: number,
): number {
  const combined = `${name} ${address}`.toLowerCase();
  const n = name.toLowerCase();
  const s = service.toLowerCase();
  const catText = categories.join(' ').toLowerCase();

  let score = baseScore;
  if (/cater/.test(s)) {
    if (/\bcater(er|ers|ing)?\b/i.test(n)) score += 60;
    else if (/banquet|marriage|wedding|event|rasoi|halwai/.test(n)) score += 30;
  } else if (/venue|hall|banquet|party plot|lawn|palace|resort|farm|ballroom|estate/.test(s)) {
    if (
      /banquet|marriage|marrige|wedding|party plot|lawn|farm ?house|palace|resort|ballroom|estate|chateau|manor|pavilion|convention/.test(
        n,
      )
    ) {
      score += 50;
    } else if (/hall|bhavan|bhawan|samaj|community|auditorium|garden/.test(n)) {
      score += 30;
    }
  } else if (/makeup|bridal|beauty|salon|parlour|parlor/.test(s)) {
    if (/bridal|makeup|makeover|studio/.test(n)) score += 45;
    else if (/beauty|salon|parlour|parlor|spa/.test(n)) score += 20;
  } else if (/sweet|mithai/.test(s)) {
    if (/mithai|sweet|farsan|halwai|confection/.test(n)) score += 45;
  } else if (/decor|décor|mandap|tent/.test(s)) {
    if (/mandap|wedding|event|tent|decorator|decorators/.test(n)) score += 50;
    else if (/decor|décor|floral|flower/.test(n)) score += 25;
  } else if (/mehendi|mehndi|henna/.test(s)) {
    if (/mehendi|mehndi|henna/.test(n)) score += 50;
  } else if (/photo|video|cinema|candid/.test(s)) {
    if (/photography|photographer|wedding|cinema|film|candid/.test(n)) score += 55;
    else if (/photo|studio|video|camera/.test(n)) score += 35;
  }

  // Reward listings that actually match user keywords or wedding/event cues.
  if (catText.includes('wedding')) score += 20;
  if (combined.includes('wedding')) score += 15;

  const words = s.split(/\s+/).filter((w) => w.length >= 4);
  for (const w of words) {
    if (n.includes(w.slice(0, 4))) score += 10;
  }
  return score;
}

function isRelevantListing(
  name: string,
  categories: string[],
  service: string,
  mode: 'places' | 'text',
): boolean {
  if (GENERIC_EXCLUSION_RE.test(name)) return false;
  const s = service.toLowerCase();
  const catText = categories.join(' ').toLowerCase();

  if (/cater/.test(s)) {
    if (CATERING_EXCLUSION_RE.test(name) || ROAD_LIKE_RE.test(name)) return false;
    if (catText.includes('catering.cafe') || catText.includes('catering.fast_food')) return false;
    return /\bcater(er|ers|ing)?\b|\bbanquet\b|\bmarriage\b|\bwedding\b|\bevent\b|\brasoi\b|\bhalwai\b/i.test(
      name,
    );
  }
  if (/decor|décor|mandap|tent/.test(s)) {
    if (DECOR_EXCLUSION_RE.test(name) || ROAD_LIKE_RE.test(name)) return false;
    return /decor|décor|mandap|event|tent|stage|flower|floral/i.test(name);
  }
  if (/mehendi|mehndi|henna/.test(s)) {
    if (ROAD_LIKE_RE.test(name) || MEHENDI_EXCLUSION_RE.test(name)) return false;
    return /mehendi|mehndi|henna/i.test(name);
  }
  if (/venue|hall|banquet|resort|hotel|lawn|palace|party plot|farm ?house|ballroom/.test(s)) {
    if (VENUE_EXCLUSION_RE.test(name)) return false;
  }
  if (/photo|video|cinema|candid/.test(s)) {
    if (PHOTO_EXCLUSION_RE.test(name) || ROAD_LIKE_RE.test(name)) return false;
  }
  if (/sweet|mithai/.test(s)) {
    if (/ice cream|naturals|coffee|cafe|pizza|burger/i.test(name)) return false;
  }
  if (/party plot/.test(s)) {
    return /party|plot|lawn|banquet|farm|hall|marriage|wedding|palace/i.test(name);
  }
  if (
    mode === 'text' &&
    ROAD_LIKE_RE.test(name) &&
    !/wedding|event|banquet|hall|palace/i.test(name)
  ) {
    return false;
  }
  return true;
}

function toCandidate(
  feature: unknown,
  service: string,
  options: { requireVendorName: boolean; baseScore: number; mode: 'places' | 'text' },
): CandidateListing | null {
  const f = record(feature);
  const props = record(f.properties);
  const id = text(props.place_id);
  const resultType = text(props.result_type).toLowerCase();
  if (NON_VENDOR_RESULT_TYPES.has(resultType)) return null;

  const rawName = text(props.name);
  const name = rawName || (options.requireVendorName ? '' : text(props.address_line1));
  if (!id || !name) return null;

  const categories = Array.isArray(props.categories)
    ? props.categories.filter((c): c is string => typeof c === 'string')
    : [];
  if (!isRelevantListing(name, categories, service, options.mode)) return null;

  const address = text(props.formatted) || text(props.address_line2);
  const contact = record(props.contact);
  const rawPhone = text(contact.phone) || text(props.phone);
  const rawSite = text(props.website) || text(contact.website);

  const directions = new URL('https://www.google.com/maps/dir/');
  directions.searchParams.set('api', '1');
  const lat = props.lat;
  const lon = props.lon;
  if (typeof lat === 'number' && typeof lon === 'number') {
    directions.searchParams.set('destination', `${lat},${lon}`);
  } else {
    directions.searchParams.set('destination', [name, address].filter(Boolean).join(', '));
  }

  const normName = normalizeName(name);
  const coordBucket =
    typeof lat === 'number' && typeof lon === 'number'
      ? `${Math.round(lat * 100)},${Math.round(lon * 100)}`
      : normalizeName(address).slice(0, 24);

  return {
    listing: {
      id,
      name,
      address,
      attributions: [
        {
          label: '© OpenStreetMap contributors',
          href: 'https://www.openstreetmap.org/copyright',
        },
      ],
      directions: directions.href,
      website: safeWebsite(rawSite),
      phone: /^\+?[\d ()-]{5,32}$/.test(rawPhone) ? rawPhone : '',
      rating: null,
      count: null,
    },
    score: scoreListing(name, address, categories, service, options.baseScore),
    dedupeKey: `${normName}|${coordBucket}`,
  };
}

async function fetchJson(url: URL) {
  const response = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Vendor search unavailable');
  const body: unknown = await response.json();
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Invalid search result');
  }
  return record(body);
}

interface SearchStep {
  url: URL;
  requireVendorName: boolean;
  baseScore: number;
  mode: 'places' | 'text';
}

function buildPlacesUrl(
  key: string,
  params: { categories: string; name?: string; lon: number; lat: number; radius?: number },
): URL {
  const url = new URL('https://api.geoapify.com/v2/places');
  url.searchParams.set('categories', params.categories);
  if (params.name) url.searchParams.set('name', params.name);
  url.searchParams.set('filter', `circle:${params.lon},${params.lat},${params.radius ?? 30000}`);
  url.searchParams.set('bias', `proximity:${params.lon},${params.lat}`);
  url.searchParams.set('limit', '25');
  url.searchParams.set('lang', 'en');
  url.searchParams.set('apiKey', key);
  return url;
}

function buildGeocodeUrl(
  key: string,
  query: string,
  options: { endpoint: 'search' | 'autocomplete'; lon?: number; lat?: number; limit?: number },
): URL {
  const url = new URL(`https://api.geoapify.com/v1/geocode/${options.endpoint}`);
  url.searchParams.set('text', query);
  url.searchParams.set('limit', String(options.limit ?? 25));
  url.searchParams.set('lang', 'en');
  if (typeof options.lat === 'number' && typeof options.lon === 'number') {
    url.searchParams.set('filter', `circle:${options.lon},${options.lat},30000`);
    url.searchParams.set('bias', `proximity:${options.lon},${options.lat}`);
  }
  url.searchParams.set('apiKey', key);
  return url;
}

export interface GeoCenter {
  lat: number;
  lon: number;
  countryCode: string;
}

const COUNTRY_ALIASES: Record<string, string> = {
  usa: 'us',
  us: 'us',
  america: 'us',
  uk: 'gb',
  gb: 'gb',
  britain: 'gb',
  england: 'gb',
  uae: 'ae',
};

/**
 * Rank up to 5 geocoding candidates so ambiguous names like "Delhi, India" vs "Delhi, LA, USA"
 * or "Tandalja, Vadodara" (suburb vs distant rural village) resolve accurately worldwide.
 */
function rankGeocodeCenters(features: unknown[], area: string): GeoCenter[] {
  const tokens = normalizeName(area)
    .split(/\s+/)
    .filter((token) => token.length >= 2);
  const scored: { center: GeoCenter; score: number; key: string }[] = [];
  const seen = new Set<string>();

  for (const feature of features) {
    const props = record(record(feature).properties);
    if (typeof props.lat !== 'number' || typeof props.lon !== 'number') continue;

    const key = `${Math.round(props.lat * 20)},${Math.round(props.lon * 20)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const formattedTokens = new Set(normalizeName(text(props.formatted)).split(/\s+/));
    const country = normalizeName(text(props.country));
    const state = normalizeName(text(props.state));
    const stateCode = normalizeName(text(props.state_code));
    const city = normalizeName(text(props.city));
    const countryCode = text(props.country_code).toLowerCase();
    const resultType = text(props.result_type).toLowerCase();
    const rank = record(props.rank);
    const importance = typeof rank.importance === 'number' ? rank.importance : 0;

    let score = importance * 50;
    if (['city', 'state', 'county', 'municipality', 'district'].includes(resultType)) {
      score += 25;
    } else if (['suburb', 'neighbourhood', 'locality'].includes(resultType)) {
      score += 20;
    }
    if (text(props.postcode)) score += 15;
    if (importance > 0) score += 25;
    if (city && tokens.includes(city)) score += 15;
    for (const token of tokens) {
      if (
        (country && (country === token || country.split(' ').includes(token))) ||
        (countryCode && COUNTRY_ALIASES[token] === countryCode) ||
        (countryCode && token === countryCode)
      ) {
        score += 80;
      } else if (
        token !== city &&
        ((state && (state === token || state.split(' ').includes(token))) ||
          (stateCode && stateCode === token))
      ) {
        score += 50;
      } else if (formattedTokens.has(token)) {
        score += 20;
      }
    }

    scored.push({ center: { lat: props.lat, lon: props.lon, countryCode }, score, key });
  }

  return scored.sort((a, b) => b.score - a.score).map((entry) => entry.center);
}

export function selectBestGeocodeCenter(features: unknown[], area: string): GeoCenter | null {
  return rankGeocodeCenters(features, area)[0] ?? null;
}

function buildSearchSteps(
  service: string,
  area: string,
  key: string,
  center: GeoCenter | null,
): SearchStep[] {
  if (!center) {
    return [
      {
        url: buildGeocodeUrl(key, `${service} ${area}`, { endpoint: 'search' }),
        requireVendorName: false,
        baseScore: 10,
        mode: 'text',
      },
    ];
  }

  const s = service.toLowerCase();
  const { lat, lon, countryCode } = center;
  const isIndia = countryCode === 'in';

  // Catering: target actual caterers & banquet restaurants — NEVER dump cafes or fast-food chains.
  if (/cater/.test(s)) {
    return [
      {
        url: buildPlacesUrl(key, {
          categories: 'catering,commercial,service,amenity',
          name: 'cater',
          lat,
          lon,
        }),
        requireVendorName: true,
        baseScore: 50,
        mode: 'places',
      },
      {
        url: buildGeocodeUrl(key, 'cater', { endpoint: 'autocomplete', lat, lon }),
        requireVendorName: true,
        baseScore: 45,
        mode: 'text',
      },
      {
        url: buildPlacesUrl(key, {
          categories: 'catering.restaurant',
          name: 'banquet',
          lat,
          lon,
        }),
        requireVendorName: true,
        baseScore: 20,
        mode: 'places',
      },
    ];
  }

  // Venues / banquet halls: combine wedding/banquet search + community halls & hotels worldwide.
  if (/venue|hall|banquet|resort|hotel|lawn|palace|party plot|farm ?house|ballroom/.test(s)) {
    const query = /party plot/.test(s)
      ? 'party plot'
      : /ballroom|resort|palace|estate|chateau|manor/.test(s)
        ? service
        : 'banquet hall';
    return [
      {
        url: buildGeocodeUrl(key, query, { endpoint: 'search', lat, lon }),
        requireVendorName: true,
        baseScore: 45,
        mode: 'text',
      },
      {
        url: buildPlacesUrl(key, {
          categories: 'catering.restaurant',
          name: 'banquet',
          lat,
          lon,
        }),
        requireVendorName: true,
        baseScore: 40,
        mode: 'places',
      },
      {
        url: buildPlacesUrl(key, {
          categories: 'activity.community_center,accommodation.hotel',
          lat,
          lon,
          radius: 25000,
        }),
        requireVendorName: true,
        baseScore: 10,
        mode: 'places',
      },
    ];
  }

  // Decorators / mandap / tent: exclude paint, laminate, veneer, tile, and hardware stores.
  // Use "mandap" in India (or if explicitly typed) and "event decor" internationally.
  if (/decor|décor|mandap|tent|lighting|stage/.test(s)) {
    const steps: SearchStep[] = [
      {
        url: buildGeocodeUrl(key, 'decor', { endpoint: 'autocomplete', lat, lon }),
        requireVendorName: true,
        baseScore: 40,
        mode: 'text',
      },
      {
        url: buildGeocodeUrl(key, isIndia || /mandap/.test(s) ? 'mandap' : 'wedding decor', {
          endpoint: 'autocomplete',
          lat,
          lon,
        }),
        requireVendorName: true,
        baseScore: 50,
        mode: 'text',
      },
    ];
    if (/flower|florist/.test(s)) {
      steps.push({
        url: buildPlacesUrl(key, {
          categories: 'commercial.florist',
          lat,
          lon,
          radius: 25000,
        }),
        requireVendorName: true,
        baseScore: 30,
        mode: 'places',
      });
    }
    return steps;
  }

  // Mehendi / henna artists: search henna, mehndi, and mehendi so global cities work too.
  if (/mehendi|mehndi|henna/.test(s)) {
    return [
      {
        url: buildGeocodeUrl(key, 'henna', { endpoint: 'autocomplete', lat, lon }),
        requireVendorName: true,
        baseScore: 45,
        mode: 'text',
      },
      {
        url: buildGeocodeUrl(key, 'mehndi', { endpoint: 'autocomplete', lat, lon }),
        requireVendorName: true,
        baseScore: 45,
        mode: 'text',
      },
      {
        url: buildGeocodeUrl(key, 'mehendi', { endpoint: 'autocomplete', lat, lon }),
        requireVendorName: true,
        baseScore: 45,
        mode: 'text',
      },
    ];
  }

  // Sweets / mithai: combine confectionery category + local mithai / sweets text search.
  if (/sweet|mithai|confection|halwai/.test(s)) {
    return [
      {
        url: buildPlacesUrl(key, {
          categories: 'commercial.food_and_drink.confectionery,commercial.food_and_drink.chocolate',
          lat,
          lon,
        }),
        requireVendorName: true,
        baseScore: 35,
        mode: 'places',
      },
      {
        url: buildGeocodeUrl(key, isIndia || /mithai|halwai/.test(s) ? 'mithai' : 'sweet shop', {
          endpoint: 'search',
          lat,
          lon,
        }),
        requireVendorName: true,
        baseScore: 40,
        mode: 'text',
      },
    ];
  }

  const category = geoapifyCategoryFor(service);
  if (category) {
    return [
      {
        url: buildPlacesUrl(key, { categories: category, lat, lon, radius: 25000 }),
        requireVendorName: true,
        baseScore: 25,
        mode: 'places',
      },
    ];
  }

  // General geo-fenced text search for photographers, pandits, and niche wedding services worldwide.
  return [
    {
      url: buildGeocodeUrl(key, service, { endpoint: 'search', lat, lon }),
      requireVendorName: false,
      baseScore: 20,
      mode: 'text',
    },
    {
      url: buildGeocodeUrl(key, service, { endpoint: 'autocomplete', lat, lon }),
      requireVendorName: true,
      baseScore: 15,
      mode: 'text',
    },
  ];
}

/**
 * Resolve a city, suburb, or locality anywhere in the world to ranked coordinates + country code
 * using both Geoapify autocomplete and search (handles "Delhi, India" vs "Delhi, LA, USA" and
 * "Tandalja, Vadodara" suburb vs rural village).
 */
export async function resolveGeoapifyCenters(area: string, key: string): Promise<GeoCenter[]> {
  const [searchGeo, autoGeo] = await Promise.allSettled([
    fetchJson(buildGeocodeUrl(key, area, { endpoint: 'search', limit: 5 })),
    fetchJson(buildGeocodeUrl(key, area, { endpoint: 'autocomplete', limit: 5 })),
  ]);
  const geoFeatures: unknown[] = [];
  for (const res of [autoGeo, searchGeo]) {
    if (res.status === 'fulfilled' && Array.isArray(res.value.features)) {
      geoFeatures.push(...res.value.features);
    }
  }
  if (searchGeo.status === 'rejected' && autoGeo.status === 'rejected') {
    throw new Error('Vendor search unavailable');
  }
  return rankGeocodeCenters(geoFeatures, area);
}

/**
 * Search wedding vendors worldwide via Geoapify Places API (free tier, no credit card required).
 * Works across all Indian states/cities and international locations with zero hardcoded data.
 * Accepts optional pre-resolved geocode centers to avoid duplicate lookups when combining APIs.
 */
export async function searchGeoapifyPlaces(
  service: string,
  area: string,
  key: string,
  preResolvedCenters?: GeoCenter[],
): Promise<GeoapifyVendorListing[]> {
  const candidates = preResolvedCenters ?? (await resolveGeoapifyCenters(area, key));
  const center = candidates[0] ?? null;

  async function runForCenter(target: GeoCenter | null) {
    const steps = buildSearchSteps(service, area, key, target);
    const settled = await Promise.allSettled(steps.map((step) => fetchJson(step.url)));

    const anySucceeded = settled.some((result) => result.status === 'fulfilled');
    if (!anySucceeded) throw new Error('Vendor search unavailable');

    const bestByKey = new Map<string, CandidateListing>();
    settled.forEach((result, index) => {
      if (result.status !== 'fulfilled') return;
      const body = result.value;
      if (body.features !== undefined && !Array.isArray(body.features)) {
        return;
      }
      const step = steps[index];
      if (!step) return;
      for (const feature of Array.isArray(body.features) ? body.features : []) {
        const candidate = toCandidate(feature, service, step);
        if (!candidate) continue;
        const existing = bestByKey.get(candidate.dedupeKey);
        if (!existing || candidate.score > existing.score) {
          bestByKey.set(candidate.dedupeKey, candidate);
        }
      }
    });

    return [...bestByKey.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_RESULTS)
      .map((entry) => entry.listing);
  }

  let ranked = await runForCenter(center);

  // If an ambiguous "Area, City" lookup hit a rural village with 0 results (e.g. Tandalja village
  // vs Tandalja suburb inside Vadodara), retry once with the next distinct geocoded center.
  if (ranked.length === 0 && candidates.length > 1) {
    const alternate = candidates[1];
    if (alternate) {
      ranked = await runForCenter(alternate);
    }
  }

  // If a strict category lookup returned zero results for a general category, try one geo-fenced
  // text fallback for non-catering/non-decor/non-mehendi terms so sparse towns still get matches.
  if (
    ranked.length === 0 &&
    center &&
    geoapifyCategoryFor(service) !== null &&
    !/venue|hall|banquet|resort|hotel|lawn|palace|party plot|farm ?house/i.test(service)
  ) {
    const fallbackBody = await fetchJson(
      buildGeocodeUrl(key, service, { endpoint: 'search', lat: center.lat, lon: center.lon }),
    );
    if (fallbackBody.features !== undefined && !Array.isArray(fallbackBody.features)) {
      throw new Error('Invalid search result');
    }
    const fallback = new Map<string, CandidateListing>();
    for (const feature of Array.isArray(fallbackBody.features) ? fallbackBody.features : []) {
      const candidate = toCandidate(feature, service, {
        requireVendorName: false,
        baseScore: 10,
        mode: 'text',
      });
      if (!candidate) continue;
      if (!fallback.has(candidate.dedupeKey)) fallback.set(candidate.dedupeKey, candidate);
    }
    return [...fallback.values()].slice(0, MAX_RESULTS).map((entry) => entry.listing);
  }

  return ranked;
}
