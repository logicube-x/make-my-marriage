import 'server-only';
import { Types } from 'mongoose';
import { findActiveEventById, findActiveEvents } from '@/modules/events/event.repository';
import { hasActiveEvent } from '@/modules/events/event.service';
import {
  addEmailGrant,
  revokeEmailGrant,
  deleteHouseholdById,
  findActiveFamilyGrantByDigest,
  findActiveLinkHouseholdIds,
  findHouseholdById,
  findHouseholds,
  insertHousehold,
  replaceFamilyGrantInTransaction,
  updateGuestReplyAtomic,
  updateHouseholdAtomic,
  type StoredHousehold,
} from '@/modules/households/household.repository';
import {
  guestExchangeSchema,
  guestRsvpSchema,
  householdCreateSchema,
  householdFilterSchema,
  householdPatchSchema,
  normalizeNameKey,
  validHouseholdId,
} from '@/modules/households/household.schema';
import type {
  GuestInvitationData,
  HouseholdCounts,
  HouseholdItem,
  HouseholdListData,
  HouseholdServiceResult,
  RsvpAnswer,
} from '@/modules/households/household.types';
import { readWedding } from '@/modules/onboarding/onboarding.repository';
import { startGuestSession, type GuestContext } from '@/server/auth/guest-session';
import type { TeamAccount } from '@/server/auth/session';
import { connectMongoDB } from '@/server/mongodb';
import { limitAttempts } from '@/server/security/auth-limits';
import { digest, token } from '@/server/security/credentials';

const defaultFamilyGrantMs = 90 * 24 * 60 * 60 * 1000;

async function resolveWeddingScope(account: TeamAccount) {
  if (!account.membership) {
    return {
      ok: false as const,
      status: 403 as const,
      code: 'WEDDING_REQUIRED',
      message: 'Complete wedding setup with a verified account to manage guests.',
    };
  }
  const wedding = await readWedding(account.membership.weddingId);
  if (!wedding) {
    return {
      ok: false as const,
      status: 404 as const,
      code: 'NOT_FOUND',
      message: 'Wedding workspace is unavailable.',
    };
  }
  return {
    ok: true as const,
    weddingId: account.membership.weddingId,
    timeZone: wedding.timeZone,
    contactsEndAt: wedding.contactsEndAt ?? null,
  };
}

function toHouseholdItem(
  household: StoredHousehold,
  eventNames: Map<string, string>,
  activeLinks: Set<string>,
): HouseholdItem {
  return {
    id: household.id,
    contactName: household.contactName,
    ...(household.email && { email: household.email }),
    cardStyle: household.cardStyle,
    inviteVersion: household.inviteVersion,
    rev: household.rev,
    hasActiveLink: activeLinks.has(household.id),
    replies: household.replies
      .filter((reply) => eventNames.has(reply.eventId))
      .map((reply) => ({
        eventId: reply.eventId,
        eventName: eventNames.get(reply.eventId) ?? 'Function',
        answer: reply.answer,
        rev: reply.rev,
        ...(reply.answeredAt && { answeredAt: reply.answeredAt.toISOString() }),
      })),
  };
}

function computeCounts(items: HouseholdItem[], eventId?: string): HouseholdCounts {
  let yes = 0;
  let no = 0;
  let pending = 0;

  if (eventId) {
    for (const item of items) {
      const reply = item.replies.find((entry) => entry.eventId === eventId);
      if (!reply) continue;
      if (reply.answer === 'YES') yes += 1;
      else if (reply.answer === 'NO') no += 1;
      else pending += 1;
    }
    return { total: yes + no + pending, yes, no, pending };
  }

  for (const item of items) {
    if (item.replies.some((entry) => entry.answer === 'YES')) yes += 1;
    else if (item.replies.length && item.replies.every((entry) => entry.answer === 'NO')) no += 1;
    else pending += 1;
  }
  return { total: items.length, yes, no, pending };
}

export async function listHouseholds(
  account: TeamAccount,
  params: URLSearchParams = new URLSearchParams(),
): Promise<HouseholdServiceResult<HouseholdListData>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsedFilter = householdFilterSchema(params);
  if (!parsedFilter.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsedFilter.message,
      fields: parsedFilter.fields,
    };
  }

  const [allHouseholds, filteredHouseholds, events, activeLinks] = await Promise.all([
    findHouseholds(scope.weddingId),
    Object.keys(parsedFilter.filter).length
      ? findHouseholds(scope.weddingId, parsedFilter.filter)
      : Promise.resolve(null),
    findActiveEvents(scope.weddingId),
    findActiveLinkHouseholdIds(scope.weddingId),
  ]);

  const eventNames = new Map(events.map((ev) => [ev.id, ev.name]));
  const allItems = allHouseholds.map((item) => toHouseholdItem(item, eventNames, activeLinks));
  const items = (filteredHouseholds ?? allHouseholds).map((item) =>
    toHouseholdItem(item, eventNames, activeLinks),
  );

  return {
    ok: true,
    data: {
      items,
      events: events.map((ev) => ({
        id: ev.id,
        name: ev.name,
        ...(ev.localDate && { localDate: ev.localDate }),
        ...(ev.localTime && { localTime: ev.localTime }),
        ...(ev.venue?.name && { venueName: ev.venue.name }),
      })),
      timeZone: scope.timeZone,
      counts: computeCounts(allItems, parsedFilter.filter.eventId),
    },
  };
}

export async function getHousehold(
  account: TeamAccount,
  householdId: string,
): Promise<HouseholdServiceResult<{ household: HouseholdItem }>> {
  if (!validHouseholdId(householdId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid household ID.' };
  }
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const [household, events, activeLinks] = await Promise.all([
    findHouseholdById(scope.weddingId, householdId),
    findActiveEvents(scope.weddingId),
    findActiveLinkHouseholdIds(scope.weddingId),
  ]);
  if (!household) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Family record not found.' };
  }
  const eventNames = new Map(events.map((ev) => [ev.id, ev.name]));
  return {
    ok: true,
    data: { household: toHouseholdItem(household, eventNames, activeLinks) },
  };
}

export async function createHousehold(
  account: TeamAccount,
  body: Record<string, unknown>,
): Promise<HouseholdServiceResult<{ household: HouseholdItem }>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = householdCreateSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const events = await findActiveEvents(scope.weddingId);
  const eventNames = new Map(events.map((ev) => [ev.id, ev.name]));
  const missing = parsed.data.eventIds.filter((id) => !eventNames.has(id));
  if (missing.length) {
    return {
      ok: false,
      status: 404,
      code: 'EVENT_NOT_FOUND',
      message: 'One or more selected events were not found in this wedding.',
    };
  }

  const created = await insertHousehold(scope.weddingId, {
    contactName: parsed.data.contactName,
    nameKey: normalizeNameKey(parsed.data.contactName),
    ...(parsed.data.email && { email: parsed.data.email }),
    cardStyle: parsed.data.cardStyle,
    eventIds: parsed.data.eventIds,
  });

  return {
    ok: true,
    data: { household: toHouseholdItem(created, eventNames, new Set()) },
  };
}

export async function updateHousehold(
  account: TeamAccount,
  householdId: string,
  body: Record<string, unknown>,
): Promise<HouseholdServiceResult<{ household: HouseholdItem }>> {
  if (!validHouseholdId(householdId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid household ID.' };
  }
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = householdPatchSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const [existing, events, activeLinks] = await Promise.all([
    findHouseholdById(scope.weddingId, householdId),
    findActiveEvents(scope.weddingId),
    findActiveLinkHouseholdIds(scope.weddingId),
  ]);
  if (!existing) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Family record not found.' };
  }
  if (existing.rev !== parsed.data.rev) {
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      currentRev: existing.rev,
      message: 'This family record changed. Refresh and try again.',
    };
  }

  const eventNames = new Map(events.map((ev) => [ev.id, ev.name]));
  const set: Record<string, unknown> = {};
  const unset: Record<string, 1> = {};

  if (parsed.data.contactName !== undefined) {
    set.contactName = parsed.data.contactName;
    set.nameKey = normalizeNameKey(parsed.data.contactName);
  }
  if ('email' in parsed.data) {
    if (parsed.data.email === null) unset.email = 1;
    else set.email = parsed.data.email;
  }
  if (parsed.data.cardStyle !== undefined) {
    set.cardStyle = parsed.data.cardStyle;
  }
  if (parsed.data.eventIds !== undefined) {
    const missing = parsed.data.eventIds.filter((id) => !eventNames.has(id));
    if (missing.length) {
      return {
        ok: false,
        status: 404,
        code: 'EVENT_NOT_FOUND',
        message: 'One or more selected events were not found in this wedding.',
      };
    }
    const existingByEvent = new Map(existing.replies.map((entry) => [entry.eventId, entry]));
    set.replies = parsed.data.eventIds.map((eventId) => {
      const prior = existingByEvent.get(eventId);
      if (prior) {
        return {
          eventId: new Types.ObjectId(eventId),
          answer: prior.answer,
          rev: prior.rev,
          ...(prior.answeredAt && { answeredAt: prior.answeredAt }),
        };
      }
      return {
        eventId: new Types.ObjectId(eventId),
        answer: 'PENDING',
        rev: 0,
      };
    });
  }

  const updated = await updateHouseholdAtomic(scope.weddingId, householdId, parsed.data.rev, {
    set,
    unset,
  });
  if (!updated) {
    const current = await findHouseholdById(scope.weddingId, householdId);
    if (!current) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Family record not found.' };
    }
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      currentRev: current.rev,
      message: 'This family record changed. Refresh and try again.',
    };
  }

  return {
    ok: true,
    data: { household: toHouseholdItem(updated, eventNames, activeLinks) },
  };
}

export async function replaceHouseholdLink(
  account: TeamAccount,
  householdId: string,
  origin: string,
): Promise<
  HouseholdServiceResult<{ inviteUrl: string; inviteVersion: number; expiresAt: string }>
> {
  if (!validHouseholdId(householdId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid household ID.' };
  }
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const now = Date.now();
  const maxExpiry = scope.contactsEndAt
    ? Math.min(now + defaultFamilyGrantMs, scope.contactsEndAt.getTime())
    : now + defaultFamilyGrantMs;

  if (maxExpiry <= now) {
    return {
      ok: false,
      status: 409,
      code: 'CONTACTS_EXPIRED',
      message: 'Invitation access has ended based on the wedding retention policy.',
    };
  }

  const rawToken = token();
  const expiresAt = new Date(maxExpiry);
  const db = await connectMongoDB();
  const newVersion = await db.transaction(async (session) => {
    // A removed function can still have a stored reply. Check before revoking any grant.
    const family = await findHouseholdById(scope.weddingId, householdId, session);
    if (!family) return null;
    const eventIds = family.replies.map((reply) => reply.eventId);
    if (!(await hasActiveEvent(scope.weddingId, eventIds, session))) return 'NO_ACTIVE_EVENTS';
    return replaceFamilyGrantInTransaction(
      scope.weddingId,
      householdId,
      digest(rawToken),
      expiresAt,
      session,
    );
  });

  if (newVersion === null) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Family record not found.' };
  }
  if (newVersion === 'NO_ACTIVE_EVENTS') {
    return {
      ok: false,
      status: 409,
      code: 'NO_ACTIVE_EVENTS',
      message: 'Select at least one active function for this family before sharing a link.',
    };
  }

  const baseOrigin = (process.env.APP_ORIGIN?.trim() || origin).replace(/\/+$/, '');
  return {
    ok: true,
    data: {
      inviteUrl: `${baseOrigin}/invite#token=${rawToken}`,
      inviteVersion: newVersion,
      expiresAt: expiresAt.toISOString(),
    },
  };
}

export async function removeHousehold(
  account: TeamAccount,
  householdId: string,
): Promise<HouseholdServiceResult<null>> {
  if (!validHouseholdId(householdId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid household ID.' };
  }
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const db = await connectMongoDB();
  const deleted = await db.transaction(async (session) => {
    return deleteHouseholdById(scope.weddingId, householdId, session);
  });
  if (!deleted) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Family record not found.' };
  }
  return { ok: true, data: null };
}

export async function exchangeGuestLink(
  body: Record<string, unknown>,
  sourceKey: string,
  previousGuestToken?: string,
): Promise<
  HouseholdServiceResult<{
    kind: 'FAMILY' | 'STREAM';
    session: { value: string; expiresAt: Date };
  }>
> {
  const retry = await limitAttempts('guest-exchange:' + sourceKey, 30);
  if (retry) {
    return {
      ok: false,
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Too many attempts. Please wait a moment and try again.',
    };
  }

  const parsed = guestExchangeSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const grant = await findActiveFamilyGrantByDigest(digest(parsed.token));
  if (!grant) {
    return {
      ok: false,
      status: 401,
      code: 'LINK_INVALID',
      message: 'This invitation link is invalid, expired, or has been replaced.',
    };
  }

  const wedding = await readWedding(grant.weddingId);
  if (!wedding) {
    return {
      ok: false,
      status: 401,
      code: 'LINK_EXPIRED',
      message: 'This link is no longer available.',
    };
  }

  if (grant.kind === 'STREAM') {
    const session = await startGuestSession(grant.id, grant.expiresAt, previousGuestToken);
    return { ok: true, data: { kind: 'STREAM', session } };
  }

  const now = Date.now();
  if (wedding.contactsEndAt && wedding.contactsEndAt.getTime() <= now) {
    return {
      ok: false,
      status: 401,
      code: 'LINK_EXPIRED',
      message: 'This invitation link has expired.',
    };
  }

  const household = await findHouseholdById(grant.weddingId, grant.householdId);
  if (!household || household.inviteVersion !== grant.inviteVersion) {
    return {
      ok: false,
      status: 401,
      code: 'LINK_REPLACED',
      message: 'This invitation link was replaced. Open the latest link sent to you.',
    };
  }

  const maxExpiry = wedding.contactsEndAt
    ? new Date(Math.min(grant.expiresAt.getTime(), wedding.contactsEndAt.getTime()))
    : grant.expiresAt;
  const session = await startGuestSession(grant.id, maxExpiry, previousGuestToken);
  return { ok: true, data: { kind: 'FAMILY', session } };
}

export async function getGuestInvitation(
  guest: GuestContext,
): Promise<HouseholdServiceResult<GuestInvitationData>> {
  const [household, events] = await Promise.all([
    findHouseholdById(guest.weddingId, guest.householdId),
    findActiveEvents(guest.weddingId),
  ]);
  if (!household || household.inviteVersion !== guest.inviteVersion) {
    return {
      ok: false,
      status: 401,
      code: 'LINK_REPLACED',
      message: 'This invitation link was replaced. Open the latest link sent to you.',
    };
  }

  const byEvent = new Map(events.map((ev) => [ev.id, ev]));
  const invitedEvents = household.replies.flatMap((reply) => {
    const event = byEvent.get(reply.eventId);
    if (!event) return [];
    const safeVenue = event.venue
      ? {
          ...(event.venue.name && { name: event.venue.name }),
          ...(event.venue.address && { address: event.venue.address }),
          ...(event.venue.landmark && { landmark: event.venue.landmark }),
          ...(event.venue.point && { point: event.venue.point }),
        }
      : undefined;
    return [
      {
        eventId: event.id,
        name: event.name,
        ...(event.description && { description: event.description }),
        ...(event.localDate && { localDate: event.localDate }),
        ...(event.localTime && { localTime: event.localTime }),
        ...(safeVenue && Object.keys(safeVenue).length && { venue: safeVenue }),
        answer: reply.answer,
        rev: reply.rev,
        ...(reply.answeredAt && { answeredAt: reply.answeredAt.toISOString() }),
      },
    ];
  });

  // Never include contactName for GENERAL cards, and never include email anywhere on guest pages.
  return {
    ok: true,
    data: {
      couple: guest.couple,
      ...(guest.weddingDate && { weddingDate: guest.weddingDate }),
      timeZone: guest.timeZone,
      cardStyle: household.cardStyle,
      ...(household.cardStyle === 'NAMED' && { contactName: household.contactName }),
      events: invitedEvents,
    },
  };
}

export async function submitGuestRsvp(
  guest: GuestContext,
  eventId: string,
  body: Record<string, unknown>,
): Promise<
  HouseholdServiceResult<{
    eventId: string;
    answer: RsvpAnswer;
    rev: number;
    answeredAt?: string;
  }>
> {
  if (!validHouseholdId(eventId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid event identifier.' };
  }

  const parsed = guestRsvpSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const activeEvent = await findActiveEventById(guest.weddingId, eventId);
  if (!activeEvent) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Event not found in invitation.' };
  }

  const updated = await updateGuestReplyAtomic(
    guest.weddingId,
    guest.householdId,
    guest.inviteVersion,
    eventId,
    parsed.data.answer,
    parsed.data.rev,
  );
  if (updated) return { ok: true, data: updated };

  // Reread under the same verified guest grant to distinguish replay, conflict, and uninvited event.
  const household = await findHouseholdById(guest.weddingId, guest.householdId);
  if (!household || household.inviteVersion !== guest.inviteVersion) {
    return {
      ok: false,
      status: 401,
      code: 'LINK_REPLACED',
      message: 'This invitation link was replaced. Open the latest link sent to you.',
    };
  }

  const entry = household.replies.find((item) => item.eventId === eventId);
  if (!entry) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Event not found in invitation.' };
  }

  // Identical replay is harmless: return current entry without advancing rev or answeredAt.
  if (entry.answer === parsed.data.answer) {
    return {
      ok: true,
      data: {
        eventId,
        answer: entry.answer,
        rev: entry.rev,
        ...(entry.answeredAt && { answeredAt: entry.answeredAt.toISOString() }),
      },
    };
  }

  return {
    ok: false,
    status: 409,
    code: 'REV_CONFLICT',
    currentAnswer: entry.answer,
    currentRev: entry.rev,
    message: 'This reply was updated elsewhere. Refresh to see the latest answer.',
  };
}

export async function issueEmailLink(
  account: TeamAccount,
  family: { id: string; inviteVersion: number; email: string; rev: number },
  origin: string,
) {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return null;
  const expiresAt = new Date(
    Math.min(Date.now() + defaultFamilyGrantMs, scope.contactsEndAt?.getTime() ?? Infinity),
  );
  if (expiresAt.getTime() <= Date.now()) return null;
  const raw = token();
  const db = await connectMongoDB();
  const created = await db.transaction((session) =>
    addEmailGrant(
      scope.weddingId,
      family.id,
      family.inviteVersion,
      family.email,
      family.rev,
      digest(raw),
      expiresAt,
      session,
    ),
  );
  if (!created) return null;
  return {
    url: origin + '/invite#token=' + raw,
    revoke: () => revokeEmailGrant(scope.weddingId, family.id, digest(raw)),
  };
}
