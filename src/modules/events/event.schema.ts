import { validCalendarDate, validLocalTime } from '@/modules/events/event-time';
import type {
  EventCreateInput,
  EventPatchInput,
  EventVenue,
  EventVenuePatch,
  GeoPoint,
} from '@/modules/events/event.types';

const objectIdPattern = /^[a-f0-9]{24}$/;
const controlChars = /\p{Cc}/u;

const createKeys = new Set(['name', 'description', 'localDate', 'localTime', 'venue']);
const patchKeys = new Set(['rev', 'name', 'description', 'localDate', 'localTime', 'venue']);
const venueKeys = new Set(['name', 'address', 'landmark', 'placeId', 'point']);
const pointKeys = new Set(['type', 'coordinates']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function cleanText(value: unknown, maxLength: number, allowNewlines = false) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length > maxLength) return undefined;
  const check = allowNewlines ? trimmed.replace(/\n/g, '') : trimmed;
  if (controlChars.test(check)) return undefined;
  return trimmed;
}

export function validEventId(value: unknown): value is string {
  return typeof value === 'string' && objectIdPattern.test(value);
}

export function parseGeoPoint(
  value: unknown,
): { ok: true; point: GeoPoint } | { ok: false; message: string } {
  if (!isPlainObject(value))
    return { ok: false, message: 'Coordinates must be a valid location point.' };
  if (Object.keys(value).some((key) => !pointKeys.has(key)))
    return { ok: false, message: 'Remove unsupported fields from venue coordinates.' };
  if (value.type !== 'Point' || !Array.isArray(value.coordinates) || value.coordinates.length !== 2)
    return {
      ok: false,
      message: 'Coordinates must use GeoJSON Point [longitude, latitude] order.',
    };
  const [lng, lat] = value.coordinates;
  if (
    typeof lng !== 'number' ||
    typeof lat !== 'number' ||
    !Number.isFinite(lng) ||
    !Number.isFinite(lat)
  )
    return { ok: false, message: 'Latitude and longitude must be valid numbers.' };
  if (lng < -180 || lng > 180)
    return { ok: false, message: 'Longitude must be between -180 and 180.' };
  if (lat < -90 || lat > 90) return { ok: false, message: 'Latitude must be between -90 and 90.' };
  return { ok: true, point: { type: 'Point', coordinates: [lng, lat] } };
}

function parseVenue(
  value: unknown,
): { ok: true; venue: EventVenue | undefined } | { ok: false; message: string; fields: string[] } {
  if (!isPlainObject(value)) {
    return { ok: false, message: 'Venue details must be an object.', fields: ['venue'] };
  }
  const unknown = Object.keys(value).filter((key) => !venueKeys.has(key));
  if (unknown.length) {
    return { ok: false, message: 'Venue contains unsupported fields.', fields: unknown };
  }

  const venue: EventVenue = {};
  if (value.name !== undefined && value.name !== null) {
    const cleaned = cleanText(value.name, 120);
    if (cleaned === undefined)
      return {
        ok: false,
        message: 'Venue name must be 120 characters or fewer.',
        fields: ['venue.name'],
      };
    if (cleaned) venue.name = cleaned;
  }
  if (value.address !== undefined && value.address !== null) {
    const cleaned = cleanText(value.address, 300, true);
    if (cleaned === undefined)
      return {
        ok: false,
        message: 'Address must be 300 characters or fewer.',
        fields: ['venue.address'],
      };
    if (cleaned) venue.address = cleaned;
  }
  if (value.landmark !== undefined && value.landmark !== null) {
    const cleaned = cleanText(value.landmark, 160);
    if (cleaned === undefined)
      return {
        ok: false,
        message: 'Landmark must be 160 characters or fewer.',
        fields: ['venue.landmark'],
      };
    if (cleaned) venue.landmark = cleaned;
  }
  if (value.placeId !== undefined && value.placeId !== null) {
    const cleaned = cleanText(value.placeId, 200);
    if (cleaned === undefined)
      return { ok: false, message: 'Invalid venue place identifier.', fields: ['venue.placeId'] };
    if (cleaned) venue.placeId = cleaned;
  }
  if (value.point !== undefined && value.point !== null) {
    const parsed = parseGeoPoint(value.point);
    if (!parsed.ok) return { ok: false, message: parsed.message, fields: ['venue.point'] };
    venue.point = parsed.point;
  }

  return { ok: true, venue: Object.keys(venue).length ? venue : undefined };
}

function parseVenuePatch(
  value: unknown,
): { ok: true; venue: EventVenuePatch } | { ok: false; message: string; fields: string[] } {
  if (!isPlainObject(value)) {
    return { ok: false, message: 'Venue details must be an object.', fields: ['venue'] };
  }
  const unknown = Object.keys(value).filter((key) => !venueKeys.has(key));
  if (unknown.length) {
    return { ok: false, message: 'Venue contains unsupported fields.', fields: unknown };
  }

  const venue: EventVenuePatch = {};
  if ('name' in value) {
    if (value.name === null || value.name === '') {
      venue.name = null;
    } else {
      const cleaned = cleanText(value.name, 120);
      if (cleaned === undefined)
        return {
          ok: false,
          message: 'Venue name must be 120 characters or fewer.',
          fields: ['venue.name'],
        };
      venue.name = cleaned || null;
    }
  }
  if ('address' in value) {
    if (value.address === null || value.address === '') {
      venue.address = null;
    } else {
      const cleaned = cleanText(value.address, 300, true);
      if (cleaned === undefined)
        return {
          ok: false,
          message: 'Address must be 300 characters or fewer.',
          fields: ['venue.address'],
        };
      venue.address = cleaned || null;
    }
  }
  if ('landmark' in value) {
    if (value.landmark === null || value.landmark === '') {
      venue.landmark = null;
    } else {
      const cleaned = cleanText(value.landmark, 160);
      if (cleaned === undefined)
        return {
          ok: false,
          message: 'Landmark must be 160 characters or fewer.',
          fields: ['venue.landmark'],
        };
      venue.landmark = cleaned || null;
    }
  }
  if ('placeId' in value) {
    if (value.placeId === null || value.placeId === '') {
      venue.placeId = null;
    } else {
      const cleaned = cleanText(value.placeId, 200);
      if (cleaned === undefined)
        return {
          ok: false,
          message: 'Invalid venue place identifier.',
          fields: ['venue.placeId'],
        };
      venue.placeId = cleaned || null;
    }
  }
  if ('point' in value) {
    if (value.point === null) {
      venue.point = null;
    } else {
      const parsed = parseGeoPoint(value.point);
      if (!parsed.ok) return { ok: false, message: parsed.message, fields: ['venue.point'] };
      venue.point = parsed.point;
    }
  }

  return { ok: true, venue };
}

export function eventCreateSchema(
  body: Record<string, unknown>,
): { ok: true; data: EventCreateInput } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => !createKeys.has(key));
  if (unknown.length) {
    return {
      ok: false,
      message: 'Remove unsupported fields before creating the event.',
      fields: unknown,
    };
  }

  const name = cleanText(body.name, 100);
  if (!name) {
    return {
      ok: false,
      message: 'Enter a function name (up to 100 characters).',
      fields: ['name'],
    };
  }

  const data: EventCreateInput = { name };

  if (body.description !== undefined && body.description !== null) {
    const description = cleanText(body.description, 500, true);
    if (description === undefined) {
      return {
        ok: false,
        message: 'Description must be 500 characters or fewer.',
        fields: ['description'],
      };
    }
    if (description) data.description = description;
  }

  if (body.localDate !== undefined && body.localDate !== null && body.localDate !== '') {
    if (typeof body.localDate !== 'string' || !validCalendarDate(body.localDate)) {
      return {
        ok: false,
        message: 'Enter a valid date in YYYY-MM-DD format.',
        fields: ['localDate'],
      };
    }
    data.localDate = body.localDate;
  }

  if (body.localTime !== undefined && body.localTime !== null && body.localTime !== '') {
    if (typeof body.localTime !== 'string' || !validLocalTime(body.localTime)) {
      return {
        ok: false,
        message: 'Enter a valid time in HH:mm format.',
        fields: ['localTime'],
      };
    }
    data.localTime = body.localTime;
  }

  if (data.localTime && !data.localDate) {
    return {
      ok: false,
      message: 'Choose a date before setting a start time.',
      fields: ['localTime'],
    };
  }

  if (body.venue !== undefined && body.venue !== null) {
    const parsedVenue = parseVenue(body.venue);
    if (!parsedVenue.ok) return parsedVenue;
    if (parsedVenue.venue) data.venue = parsedVenue.venue;
  }

  return { ok: true, data };
}

export function eventPatchSchema(
  body: Record<string, unknown>,
): { ok: true; data: EventPatchInput } | { ok: false; message: string; fields: string[] } {
  if ('status' in body) {
    return {
      ok: false,
      message: 'Live event status can only be changed in Wedding Day Mode.',
      fields: ['status'],
    };
  }
  const unknown = Object.keys(body).filter((key) => !patchKeys.has(key));
  if (unknown.length) {
    return {
      ok: false,
      message: 'Remove unsupported fields before saving changes.',
      fields: unknown,
    };
  }

  if (typeof body.rev !== 'number' || !Number.isSafeInteger(body.rev) || body.rev < 0) {
    return { ok: false, message: 'A valid revision number is required.', fields: ['rev'] };
  }

  const data: EventPatchInput = { rev: body.rev };
  let changed = false;

  if ('name' in body) {
    const name = cleanText(body.name, 100);
    if (!name) {
      return {
        ok: false,
        message: 'Enter a function name (up to 100 characters).',
        fields: ['name'],
      };
    }
    data.name = name;
    changed = true;
  }

  if ('description' in body) {
    if (body.description === null || body.description === '') {
      data.description = null;
    } else {
      const description = cleanText(body.description, 500, true);
      if (description === undefined) {
        return {
          ok: false,
          message: 'Description must be 500 characters or fewer.',
          fields: ['description'],
        };
      }
      data.description = description || null;
    }
    changed = true;
  }

  if ('localDate' in body) {
    if (body.localDate === null || body.localDate === '') {
      data.localDate = null;
    } else {
      if (typeof body.localDate !== 'string' || !validCalendarDate(body.localDate)) {
        return {
          ok: false,
          message: 'Enter a valid date in YYYY-MM-DD format.',
          fields: ['localDate'],
        };
      }
      data.localDate = body.localDate;
    }
    changed = true;
  }

  if ('localTime' in body) {
    if (body.localTime === null || body.localTime === '') {
      data.localTime = null;
    } else {
      if (typeof body.localTime !== 'string' || !validLocalTime(body.localTime)) {
        return {
          ok: false,
          message: 'Enter a valid time in HH:mm format.',
          fields: ['localTime'],
        };
      }
      data.localTime = body.localTime;
    }
    changed = true;
  }

  if ('venue' in body) {
    if (body.venue === null) {
      data.venue = null;
    } else {
      const parsedVenue = parseVenuePatch(body.venue);
      if (!parsedVenue.ok) return parsedVenue;
      data.venue = parsedVenue.venue;
    }
    changed = true;
  }

  if (!changed) {
    return { ok: false, message: 'Provide at least one field to update.', fields: [] };
  }

  return { ok: true, data };
}

export function eventDeleteSchema(
  body: Record<string, unknown>,
): { ok: true; rev: number } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => key !== 'rev');
  if (unknown.length) {
    return { ok: false, message: 'Unsupported fields in delete request.', fields: unknown };
  }
  if (typeof body.rev !== 'number' || !Number.isSafeInteger(body.rev) || body.rev < 0) {
    return { ok: false, message: 'A valid revision number is required.', fields: ['rev'] };
  }
  return { ok: true, rev: body.rev };
}
