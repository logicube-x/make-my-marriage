import { validCalendarDate, validLocalTime } from '@/modules/events/event-time';
import { eventStatuses, type EventStatus } from '@/modules/events/event.types';
import type { DayEventPatchInput } from '@/modules/day/day.types';

const patchKeys = new Set(['rev', 'status', 'localDate', 'localTime']);

export function dayQuerySchema(
  params: URLSearchParams,
): { ok: true; date?: string } | { ok: false; message: string; fields: string[] } {
  for (const key of params.keys()) {
    if (key !== 'date') {
      return { ok: false, message: 'Unsupported query parameter.', fields: [key] };
    }
  }
  const rawDate = params.get('date');
  if (rawDate === null || rawDate === '') return { ok: true };
  if (!validCalendarDate(rawDate)) {
    return { ok: false, message: 'Choose a valid calendar date (YYYY-MM-DD).', fields: ['date'] };
  }
  return { ok: true, date: rawDate };
}

export function dayEventPatchSchema(
  body: Record<string, unknown>,
): { ok: true; data: DayEventPatchInput } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => !patchKeys.has(key));
  if (unknown.length) {
    return {
      ok: false,
      message: 'Remove unsupported fields before saving live updates.',
      fields: unknown,
    };
  }

  if (typeof body.rev !== 'number' || !Number.isSafeInteger(body.rev) || body.rev < 0) {
    return { ok: false, message: 'A valid revision number is required.', fields: ['rev'] };
  }

  const data: DayEventPatchInput = { rev: body.rev };
  let changed = false;

  if ('status' in body) {
    if (typeof body.status !== 'string' || !eventStatuses.includes(body.status as EventStatus)) {
      return {
        ok: false,
        message: 'Choose Scheduled, In progress, or Completed.',
        fields: ['status'],
      };
    }
    data.status = body.status as EventStatus;
    changed = true;
  }

  if ('localDate' in body) {
    if (typeof body.localDate !== 'string' || !validCalendarDate(body.localDate)) {
      return {
        ok: false,
        message: 'Choose a valid calendar date (YYYY-MM-DD).',
        fields: ['localDate'],
      };
    }
    data.localDate = body.localDate;
    changed = true;
  }

  if ('localTime' in body) {
    if (typeof body.localTime !== 'string' || !validLocalTime(body.localTime)) {
      return {
        ok: false,
        message: 'Choose a valid start time (HH:mm).',
        fields: ['localTime'],
      };
    }
    data.localTime = body.localTime;
    changed = true;
  }

  if (!changed) {
    return {
      ok: false,
      message: 'Provide a status, date, or time update.',
      fields: [],
    };
  }

  return { ok: true, data };
}
