import 'server-only';
import {
  findActiveEventById,
  findActiveEvents,
  findEventRevision,
  insertEvent,
  softRemoveEventAtomic,
  updateEventAtomic,
  type StoredEvent,
} from '@/modules/events/event.repository';
import {
  eventCreateSchema,
  eventDeleteSchema,
  eventPatchSchema,
  validEventId,
} from '@/modules/events/event.schema';
import { computeStartsAt, isEventOnLocalDay, localTodayInZone } from '@/modules/events/event-time';
import type {
  EventDetailData,
  EventListData,
  EventServiceResult,
  EventSummary,
  EventVenue,
} from '@/modules/events/event.types';
import { aggregateRsvpCountsByEvent } from '@/modules/households/household.repository';
import { promoteWeddingToActive, readWedding } from '@/modules/onboarding/onboarding.repository';
import {
  countPendingTasksByEvent,
  findTasksForEvent,
  hasCompletedTask,
  unlinkTasksForEvent,
} from '@/modules/tasks/task.repository';
import type { TeamAccount } from '@/server/auth/session';
import { connectMongoDB } from '@/server/mongodb';

export { hasActiveEvent } from '@/modules/events/event.repository';

function toSummary(
  event: StoredEvent,
  pendingTaskCount = 0,
  rsvp = { yes: 0, no: 0, pending: 0 },
): EventSummary {
  return {
    id: event.id,
    name: event.name,
    ...(event.description && { description: event.description }),
    ...(event.localDate && { localDate: event.localDate }),
    ...(event.localTime && { localTime: event.localTime }),
    ...(event.startsAt && { startsAt: event.startsAt.toISOString() }),
    ...(event.venue && { venue: event.venue }),
    status: event.status,
    rev: event.rev,
    pendingTaskCount,
    invitedCount: rsvp.yes + rsvp.no + rsvp.pending,
    attendingCount: rsvp.yes,
    awaitingCount: rsvp.pending,
    photoCount: 0,
  };
}

function compareDated(a: StoredEvent, b: StoredEvent) {
  const dateA = a.localDate ?? '';
  const dateB = b.localDate ?? '';
  if (dateA !== dateB) return dateA.localeCompare(dateB);
  const timeA = a.localTime ?? '99:99';
  const timeB = b.localTime ?? '99:99';
  if (timeA !== timeB) return timeA.localeCompare(timeB);
  return a.id.localeCompare(b.id);
}

async function resolveWeddingScope(account: TeamAccount) {
  if (!account.membership) {
    return {
      ok: false as const,
      status: 403 as const,
      code: 'WEDDING_REQUIRED',
      message: 'Complete wedding setup with a verified account to manage events.',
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
    state: wedding.state,
  };
}

export async function listEvents(account: TeamAccount): Promise<EventServiceResult<EventListData>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const [events, pendingCounts, rsvpCounts] = await Promise.all([
    findActiveEvents(scope.weddingId),
    countPendingTasksByEvent(scope.weddingId),
    aggregateRsvpCountsByEvent(scope.weddingId),
  ]);
  const dated = events
    .filter((item) => Boolean(item.localDate))
    .sort(compareDated)
    .map((item) => toSummary(item, pendingCounts.get(item.id) ?? 0, rsvpCounts.get(item.id)));
  const undated = events
    .filter((item) => !item.localDate)
    .map((item) => toSummary(item, pendingCounts.get(item.id) ?? 0, rsvpCounts.get(item.id)));

  return {
    ok: true,
    data: {
      dated,
      undated,
      timeZone: scope.timeZone,
      counts: {
        total: dated.length + undated.length,
        dated: dated.length,
        undated: undated.length,
      },
    },
  };
}

export async function listUpcomingEvents(
  account: TeamAccount,
  limit = 4,
): Promise<{ events: EventSummary[]; timeZone: string } | null> {
  if (!account.membership) return null;
  const result = await listEvents(account);
  if (!result.ok) return null;
  const today = localTodayInZone(result.data.timeZone);
  const ordered = result.data.dated.filter(
    (item) => item.status !== 'COMPLETED' && (item.localDate ?? '') >= today,
  );
  return {
    events: ordered.slice(0, limit),
    timeZone: result.data.timeZone,
  };
}

export async function getEvent(
  account: TeamAccount,
  eventId: string,
): Promise<EventServiceResult<EventDetailData>> {
  if (!validEventId(eventId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid event identifier.' };
  }
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const [event, linkedTasks, rsvpCounts] = await Promise.all([
    findActiveEventById(scope.weddingId, eventId),
    findTasksForEvent(scope.weddingId, eventId),
    aggregateRsvpCountsByEvent(scope.weddingId),
  ]);
  if (!event) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Event not found.' };
  }

  const pendingTaskCount = linkedTasks.filter((task) => task.status === 'PENDING').length;
  const rsvpSummary = rsvpCounts.get(event.id) ?? { yes: 0, no: 0, pending: 0 };

  return {
    ok: true,
    data: {
      event: toSummary(event, pendingTaskCount, rsvpSummary),
      timeZone: scope.timeZone,
      affectedCount: rsvpSummary.yes + rsvpSummary.no + rsvpSummary.pending,
      rsvpSummary,
      tasks: linkedTasks.map((task) => ({
        id: task.id,
        title: task.title,
        status: task.status,
        ...(task.dueOn && { dueOn: task.dueOn }),
        dueMode: task.dueMode,
      })),
    },
  };
}

export async function createEvent(
  account: TeamAccount,
  body: Record<string, unknown>,
): Promise<EventServiceResult<{ event: EventSummary; timeZone: string }>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = eventCreateSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const startsAt = computeStartsAt(parsed.data.localDate, parsed.data.localTime, scope.timeZone);
  const created = await insertEvent(scope.weddingId, {
    ...parsed.data,
    ...(startsAt && { startsAt }),
  });

  if (scope.state === 'DRAFT' && (await hasCompletedTask(scope.weddingId))) {
    await promoteWeddingToActive(scope.weddingId);
  }

  return {
    ok: true,
    data: { event: toSummary(created), timeZone: scope.timeZone },
  };
}

export async function updateEvent(
  account: TeamAccount,
  eventId: string,
  body: Record<string, unknown>,
): Promise<EventServiceResult<{ event: EventSummary; affectedCount: number; timeZone: string }>> {
  if (!validEventId(eventId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid event identifier.' };
  }
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = eventPatchSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const existing = await findActiveEventById(scope.weddingId, eventId);
  if (!existing) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Event not found.' };
  }

  if (existing.rev !== parsed.data.rev) {
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      currentRev: existing.rev,
      message: 'This event changed. Refresh and try again.',
    };
  }

  const touchesSchedule =
    ('localDate' in parsed.data && (parsed.data.localDate ?? undefined) !== existing.localDate) ||
    ('localTime' in parsed.data && (parsed.data.localTime ?? undefined) !== existing.localTime);

  if (
    touchesSchedule &&
    (existing.status === 'IN_PROGRESS' || isEventOnLocalDay(existing.localDate, scope.timeZone))
  ) {
    return {
      ok: false,
      status: 403,
      code: 'LIVE_CHANGE_FORBIDDEN',
      message: 'Schedule changes on the event day or while in progress require Wedding Day Mode.',
    };
  }

  const nextDate =
    'localDate' in parsed.data ? (parsed.data.localDate ?? undefined) : existing.localDate;
  const clearingDate = 'localDate' in parsed.data && parsed.data.localDate === null;
  const suppliedTime = 'localTime' in parsed.data ? parsed.data.localTime : undefined;
  let nextTime =
    'localTime' in parsed.data ? (parsed.data.localTime ?? undefined) : existing.localTime;

  if (!nextDate && nextTime) {
    if (clearingDate && !suppliedTime) {
      nextTime = undefined;
    } else {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_INPUT',
        message: 'Choose a date before setting a start time.',
        fields: ['localTime'],
      };
    }
  }

  const nextStartsAt = computeStartsAt(nextDate, nextTime, scope.timeZone);

  const set: Record<string, unknown> = {};
  const unset: Record<string, 1> = {};

  if ('name' in parsed.data && parsed.data.name !== undefined) set.name = parsed.data.name;
  if ('description' in parsed.data) {
    if (parsed.data.description === null) unset.description = 1;
    else set.description = parsed.data.description;
  }
  if ('localDate' in parsed.data) {
    if (parsed.data.localDate === null) unset.localDate = 1;
    else set.localDate = parsed.data.localDate;
  }
  if ('localTime' in parsed.data) {
    if (parsed.data.localTime === null) unset.localTime = 1;
    else set.localTime = parsed.data.localTime;
  } else if (clearingDate && existing.localTime) {
    unset.localTime = 1;
  }
  if ('localDate' in parsed.data || 'localTime' in parsed.data) {
    if (nextStartsAt) set.startsAt = nextStartsAt;
    else unset.startsAt = 1;
  }
  if ('venue' in parsed.data) {
    if (parsed.data.venue === null) {
      unset.venue = 1;
    } else if (parsed.data.venue) {
      const patch = parsed.data.venue;
      const mergedVenue: EventVenue = { ...existing.venue };
      for (const key of ['name', 'address', 'landmark', 'placeId'] as const) {
        if (!(key in patch)) continue;
        const value = patch[key];
        if (value === null || value === undefined) delete mergedVenue[key];
        else mergedVenue[key] = value;
      }
      if ('point' in patch) {
        if (patch.point === null || patch.point === undefined) delete mergedVenue.point;
        else mergedVenue.point = patch.point;
      }
      if (Object.keys(mergedVenue).length) set.venue = mergedVenue;
      else unset.venue = 1;
    }
  }

  const updated = await updateEventAtomic(scope.weddingId, eventId, parsed.data.rev, {
    set,
    unset,
  });
  if (!updated) {
    const current = await findEventRevision(scope.weddingId, eventId);
    if (!current) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Event not found.' };
    }
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      currentRev: current.rev,
      message: 'This event changed. Refresh and try again.',
    };
  }

  return {
    ok: true,
    data: { event: toSummary(updated), affectedCount: 0, timeZone: scope.timeZone },
  };
}

export async function removeEvent(
  account: TeamAccount,
  eventId: string,
  body: Record<string, unknown>,
): Promise<EventServiceResult<null>> {
  if (!validEventId(eventId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid event identifier.' };
  }
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = eventDeleteSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const existing = await findEventRevision(scope.weddingId, eventId);
  if (!existing) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Event not found.' };
  }

  if (existing.rev !== parsed.rev) {
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      currentRev: existing.rev,
      message: 'This event changed. Refresh and try again.',
    };
  }

  const db = await connectMongoDB();
  const outcome = await db.transaction(async (session) => {
    const removed = await softRemoveEventAtomic(scope.weddingId, eventId, parsed.rev, session);
    if (!removed) return false;
    await unlinkTasksForEvent(scope.weddingId, eventId, session);
    return true;
  });
  if (!outcome) {
    const current = await findEventRevision(scope.weddingId, eventId);
    if (!current) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Event not found.' };
    }
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      currentRev: current.rev,
      message: 'This event changed. Refresh and try again.',
    };
  }

  return { ok: true, data: null };
}
