import 'server-only';
import { dayEventPatchSchema, dayQuerySchema } from '@/modules/day/day.schema';
import type {
  DayEventPatchResult,
  DayScheduleData,
  DayServiceResult,
} from '@/modules/day/day.types';
import { computeStartsAt, localTodayInZone } from '@/modules/events/event-time';
import {
  findActiveEventById,
  findActiveEvents,
  findEventRevision,
  updateEventAtomic,
  type StoredEvent,
} from '@/modules/events/event.repository';
import { validEventId } from '@/modules/events/event.schema';
import type { EventSummary } from '@/modules/events/event.types';
import { aggregateRsvpCountsByEvent } from '@/modules/households/household.repository';
import { readWedding } from '@/modules/onboarding/onboarding.repository';
import { countPendingTasksByEvent } from '@/modules/tasks/task.repository';
import type { TeamAccount } from '@/server/auth/session';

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

function compareByTime(a: StoredEvent, b: StoredEvent) {
  const timeA = a.localTime ?? '99:99';
  const timeB = b.localTime ?? '99:99';
  if (timeA !== timeB) return timeA.localeCompare(timeB);
  return a.id.localeCompare(b.id);
}

async function resolveAdminScope(account: TeamAccount) {
  if (!account.membership) {
    return {
      ok: false as const,
      status: 403 as const,
      code: 'WEDDING_REQUIRED',
      message: 'Complete wedding setup with a verified account to open Wedding Day Mode.',
    };
  }
  if (account.membership.role !== 'ADMIN') {
    return {
      ok: false as const,
      status: 403 as const,
      code: 'ADMIN_ONLY',
      message: 'Wedding Day Mode is reserved for Admins.',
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
    weddingDate: wedding.weddingDate ?? null,
  };
}

export async function getDaySchedule(
  account: TeamAccount,
  params: URLSearchParams = new URLSearchParams(),
): Promise<DayServiceResult<DayScheduleData>> {
  const scope = await resolveAdminScope(account);
  if (!scope.ok) return scope;

  const parsed = dayQuerySchema(params);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const today = localTodayInZone(scope.timeZone);
  const selectedDate = parsed.date ?? today;

  const [allEvents, pendingCounts, rsvpCounts] = await Promise.all([
    findActiveEvents(scope.weddingId),
    countPendingTasksByEvent(scope.weddingId),
    aggregateRsvpCountsByEvent(scope.weddingId),
  ]);

  const dateSet = new Set<string>();
  for (const event of allEvents) {
    if (event.localDate) dateSet.add(event.localDate);
  }
  const availableDates = Array.from(dateSet).sort((a, b) => a.localeCompare(b));

  const dayEvents = allEvents
    .filter((event) => event.localDate === selectedDate)
    .sort(compareByTime)
    .map((event) => toSummary(event, pendingCounts.get(event.id) ?? 0, rsvpCounts.get(event.id)));

  let scheduled = 0;
  let inProgress = 0;
  let completed = 0;
  for (const event of dayEvents) {
    if (event.status === 'IN_PROGRESS') inProgress += 1;
    else if (event.status === 'COMPLETED') completed += 1;
    else scheduled += 1;
  }

  return {
    ok: true,
    data: {
      date: selectedDate,
      today,
      timeZone: scope.timeZone,
      weddingDate: scope.weddingDate,
      availableDates,
      events: dayEvents,
      counts: {
        total: dayEvents.length,
        scheduled,
        inProgress,
        completed,
      },
      updatedAt: new Date().toISOString(),
    },
  };
}

export async function updateDayEvent(
  account: TeamAccount,
  eventId: string,
  body: Record<string, unknown>,
): Promise<DayServiceResult<DayEventPatchResult>> {
  const scope = await resolveAdminScope(account);
  if (!scope.ok) return scope;

  if (!validEventId(eventId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid event identifier.' };
  }

  const parsed = dayEventPatchSchema(body);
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
      message: 'This schedule changed elsewhere. Refresh and try again.',
    };
  }

  const nextDate = parsed.data.localDate ?? existing.localDate;
  const nextTime = parsed.data.localTime ?? existing.localTime;
  if (parsed.data.localTime !== undefined && !nextDate) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'Choose a date before setting a start time.',
      fields: ['localTime'],
    };
  }

  const set: Record<string, unknown> = {};
  const unset: Record<string, 1> = {};

  if (parsed.data.status !== undefined) set.status = parsed.data.status;
  if (parsed.data.localDate !== undefined) set.localDate = parsed.data.localDate;
  if (parsed.data.localTime !== undefined) set.localTime = parsed.data.localTime;

  if (parsed.data.localDate !== undefined || parsed.data.localTime !== undefined) {
    const startsAt = computeStartsAt(nextDate, nextTime, scope.timeZone);
    if (startsAt) set.startsAt = startsAt;
    else unset.startsAt = 1;
  }

  const updated = await updateEventAtomic(scope.weddingId, eventId, parsed.data.rev, {
    set,
    unset,
  });
  if (!updated) {
    const latest = await findEventRevision(scope.weddingId, eventId);
    if (!latest) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Event not found.' };
    }
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      currentRev: latest.rev,
      message: 'This schedule changed elsewhere. Refresh and try again.',
    };
  }

  const [pendingCounts, rsvpCounts] = await Promise.all([
    countPendingTasksByEvent(scope.weddingId),
    aggregateRsvpCountsByEvent(scope.weddingId),
  ]);
  const rsvp = rsvpCounts.get(updated.id) ?? { yes: 0, no: 0, pending: 0 };
  const affectedCount = rsvp.yes + rsvp.no + rsvp.pending;

  return {
    ok: true,
    data: {
      event: toSummary(updated, pendingCounts.get(updated.id) ?? 0, rsvp),
      affectedCount,
      timeZone: scope.timeZone,
      updatedAt: new Date().toISOString(),
    },
  };
}
