import {
  cardStyles,
  rsvpAnswers,
  type CardStyle,
  type GuestReplyChoice,
  type HouseholdCreateInput,
  type HouseholdFilter,
  type HouseholdPatchInput,
  type RsvpAnswer,
} from '@/modules/households/household.types';

const objectIdPattern = /^[a-f0-9]{24}$/;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const localPartPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const domainLabelPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const controlChars = /\p{Cc}/u;

const createKeys = new Set(['contactName', 'email', 'cardStyle', 'eventIds']);
const patchKeys = new Set(['rev', 'contactName', 'email', 'cardStyle', 'eventIds']);
const filterKeys = new Set(['q', 'eventId', 'answer']);

export function validHouseholdId(value: unknown): value is string {
  return typeof value === 'string' && objectIdPattern.test(value);
}

export function validGuestToken(value: unknown): value is string {
  return typeof value === 'string' && tokenPattern.test(value);
}

export function normalizeNameKey(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function cleanContactName(value: unknown) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 120 || controlChars.test(trimmed)) return undefined;
  return trimmed;
}

export function cleanEmail(value: unknown) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.length > 254) return undefined;
  const [local, domain, extra] = trimmed.split('@');
  if (!local || !domain || extra !== undefined) return undefined;
  if (
    local.length > 64 ||
    !localPartPattern.test(local) ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..')
  )
    return undefined;
  const labels = domain.split('.');
  if (labels.length < 2 || !labels.every((label) => domainLabelPattern.test(label)))
    return undefined;
  return trimmed;
}

function parseEventIds(
  value: unknown,
): { ok: true; eventIds: string[] } | { ok: false; message: string; fields: string[] } {
  if (!Array.isArray(value) || value.length === 0) {
    return {
      ok: false,
      message: 'Select at least one wedding function for this family.',
      fields: ['eventIds'],
    };
  }
  if (value.length > 50) {
    return { ok: false, message: 'Select up to 50 functions.', fields: ['eventIds'] };
  }
  const seen = new Set<string>();
  const eventIds: string[] = [];
  for (const item of value) {
    if (!validHouseholdId(item)) {
      return { ok: false, message: 'Invalid event selected.', fields: ['eventIds'] };
    }
    if (seen.has(item)) {
      return { ok: false, message: 'Duplicate event selected.', fields: ['eventIds'] };
    }
    seen.add(item);
    eventIds.push(item);
  }
  return { ok: true, eventIds };
}

export function householdCreateSchema(
  body: Record<string, unknown>,
): { ok: true; data: HouseholdCreateInput } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => !createKeys.has(key));
  if (unknown.length) {
    return { ok: false, message: 'Remove unsupported fields before saving.', fields: unknown };
  }

  const contactName = cleanContactName(body.contactName);
  if (!contactName) {
    return {
      ok: false,
      message: 'Enter a primary contact name (up to 120 characters).',
      fields: ['contactName'],
    };
  }

  let email: string | undefined;
  if (body.email !== undefined && body.email !== null && body.email !== '') {
    const cleaned = cleanEmail(body.email);
    if (cleaned === undefined) {
      return { ok: false, message: 'Enter a valid email address.', fields: ['email'] };
    }
    if (cleaned) email = cleaned;
  }

  if (typeof body.cardStyle !== 'string' || !cardStyles.includes(body.cardStyle as CardStyle)) {
    return { ok: false, message: 'Choose General or Named card style.', fields: ['cardStyle'] };
  }

  const parsedEvents = parseEventIds(body.eventIds);
  if (!parsedEvents.ok) return parsedEvents;

  return {
    ok: true,
    data: {
      contactName,
      ...(email && { email }),
      cardStyle: body.cardStyle as CardStyle,
      eventIds: parsedEvents.eventIds,
    },
  };
}

export function householdPatchSchema(
  body: Record<string, unknown>,
): { ok: true; data: HouseholdPatchInput } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => !patchKeys.has(key));
  if (unknown.length) {
    return { ok: false, message: 'Remove unsupported fields before saving.', fields: unknown };
  }

  if (typeof body.rev !== 'number' || !Number.isSafeInteger(body.rev) || body.rev < 0) {
    return {
      ok: false,
      message: 'A valid revision number is required.',
      fields: ['rev'],
    };
  }

  const data: HouseholdPatchInput = { rev: body.rev };
  let changed = false;

  if ('contactName' in body) {
    const contactName = cleanContactName(body.contactName);
    if (!contactName) {
      return {
        ok: false,
        message: 'Enter a primary contact name (up to 120 characters).',
        fields: ['contactName'],
      };
    }
    data.contactName = contactName;
    changed = true;
  }

  if ('email' in body) {
    if (body.email === null || body.email === '') {
      data.email = null;
    } else {
      const cleaned = cleanEmail(body.email);
      if (cleaned === undefined) {
        return { ok: false, message: 'Enter a valid email address.', fields: ['email'] };
      }
      data.email = cleaned || null;
    }
    changed = true;
  }

  if ('cardStyle' in body) {
    if (typeof body.cardStyle !== 'string' || !cardStyles.includes(body.cardStyle as CardStyle)) {
      return { ok: false, message: 'Choose General or Named card style.', fields: ['cardStyle'] };
    }
    data.cardStyle = body.cardStyle as CardStyle;
    changed = true;
  }

  if ('eventIds' in body) {
    const parsedEvents = parseEventIds(body.eventIds);
    if (!parsedEvents.ok) return parsedEvents;
    data.eventIds = parsedEvents.eventIds;
    changed = true;
  }

  if (!changed) {
    return { ok: false, message: 'Provide at least one field to update.', fields: [] };
  }

  return { ok: true, data };
}

export function householdFilterSchema(
  params: URLSearchParams,
): { ok: true; filter: HouseholdFilter } | { ok: false; message: string; fields: string[] } {
  for (const key of params.keys()) {
    if (!filterKeys.has(key)) {
      return { ok: false, message: 'Unsupported filter parameter.', fields: [key] };
    }
  }

  const filter: HouseholdFilter = {};
  const q = params.get('q')?.trim();
  if (q) filter.q = normalizeNameKey(q).slice(0, 100);

  const eventId = params.get('eventId');
  if (eventId) {
    if (!validHouseholdId(eventId)) {
      return { ok: false, message: 'Invalid event filter.', fields: ['eventId'] };
    }
    filter.eventId = eventId;
  }

  const answer = params.get('answer');
  if (answer) {
    if (!rsvpAnswers.includes(answer as RsvpAnswer)) {
      return { ok: false, message: 'Invalid reply filter.', fields: ['answer'] };
    }
    filter.answer = answer as RsvpAnswer;
  }

  return { ok: true, filter };
}

export function guestExchangeSchema(
  body: Record<string, unknown>,
): { ok: true; token: string } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => key !== 'token');
  if (unknown.length) {
    return { ok: false, message: 'Remove unsupported fields.', fields: unknown };
  }
  if (!validGuestToken(body.token)) {
    return { ok: false, message: 'This invitation link is invalid.', fields: ['token'] };
  }
  return { ok: true, token: body.token };
}

export function guestRsvpSchema(
  body: Record<string, unknown>,
):
  | { ok: true; data: { answer: GuestReplyChoice; rev: number } }
  | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => key !== 'answer' && key !== 'rev');
  if (unknown.length) {
    return { ok: false, message: 'Only answer and revision are allowed.', fields: unknown };
  }
  if (body.answer !== 'YES' && body.answer !== 'NO') {
    return { ok: false, message: 'Choose Attending or Not attending.', fields: ['answer'] };
  }
  if (typeof body.rev !== 'number' || !Number.isSafeInteger(body.rev) || body.rev < 0) {
    return { ok: false, message: 'A valid reply revision is required.', fields: ['rev'] };
  }
  return { ok: true, data: { answer: body.answer, rev: body.rev } };
}
