import { validCalendarDate } from '@/modules/events/event-time';
import {
  taskStatuses,
  type TaskCreateInput,
  type TaskFilter,
  type TaskPatchInput,
  type TaskStatus,
} from '@/modules/tasks/task.types';

const objectIdPattern = /^[a-f0-9]{24}$/;
const controlChars = /\p{Cc}/u;

const createKeys = new Set(['title', 'eventId', 'assigneeId', 'dueOn']);
const patchKeys = new Set(['title', 'status', 'eventId', 'assigneeId', 'dueOn']);
const filterKeys = new Set(['status', 'eventId', 'assigneeId']);

export function validTaskId(value: unknown): value is string {
  return typeof value === 'string' && objectIdPattern.test(value);
}

export function isTaskOverdue(status: TaskStatus, dueOn: string | undefined, today: string) {
  return status === 'PENDING' && Boolean(dueOn && dueOn < today);
}

function cleanTitle(value: unknown) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 160 || controlChars.test(trimmed)) return undefined;
  return trimmed;
}

export function taskCreateSchema(
  body: Record<string, unknown>,
): { ok: true; data: TaskCreateInput } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => !createKeys.has(key));
  if (unknown.length) {
    return {
      ok: false,
      message: 'Remove unsupported fields before creating the task.',
      fields: unknown,
    };
  }

  const title = cleanTitle(body.title);
  if (!title) {
    return {
      ok: false,
      message: 'Enter a task title (up to 160 characters).',
      fields: ['title'],
    };
  }

  const data: TaskCreateInput = { title };

  if (body.eventId !== undefined && body.eventId !== null && body.eventId !== '') {
    if (!validTaskId(body.eventId)) {
      return { ok: false, message: 'Select a valid event.', fields: ['eventId'] };
    }
    data.eventId = body.eventId;
  }

  if (body.assigneeId !== undefined && body.assigneeId !== null && body.assigneeId !== '') {
    if (!validTaskId(body.assigneeId)) {
      return { ok: false, message: 'Select a valid team member.', fields: ['assigneeId'] };
    }
    data.assigneeId = body.assigneeId;
  }

  if (body.dueOn !== undefined && body.dueOn !== null && body.dueOn !== '') {
    if (typeof body.dueOn !== 'string' || !validCalendarDate(body.dueOn)) {
      return {
        ok: false,
        message: 'Enter a valid due date in YYYY-MM-DD format.',
        fields: ['dueOn'],
      };
    }
    data.dueOn = body.dueOn;
  }

  return { ok: true, data };
}

export function taskPatchSchema(
  body: Record<string, unknown>,
): { ok: true; data: TaskPatchInput } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => !patchKeys.has(key));
  if (unknown.length) {
    return {
      ok: false,
      message: 'Remove unsupported fields before saving changes.',
      fields: unknown,
    };
  }

  const data: TaskPatchInput = {};
  let changed = false;

  if ('title' in body) {
    const title = cleanTitle(body.title);
    if (!title) {
      return {
        ok: false,
        message: 'Enter a task title (up to 160 characters).',
        fields: ['title'],
      };
    }
    data.title = title;
    changed = true;
  }

  if ('status' in body) {
    if (typeof body.status !== 'string' || !taskStatuses.includes(body.status as TaskStatus)) {
      return { ok: false, message: 'Choose Pending or Completed.', fields: ['status'] };
    }
    data.status = body.status as TaskStatus;
    changed = true;
  }

  if ('eventId' in body) {
    if (body.eventId === null || body.eventId === '') {
      data.eventId = null;
    } else if (!validTaskId(body.eventId)) {
      return { ok: false, message: 'Select a valid event.', fields: ['eventId'] };
    } else {
      data.eventId = body.eventId;
    }
    changed = true;
  }

  if ('assigneeId' in body) {
    if (body.assigneeId === null || body.assigneeId === '') {
      data.assigneeId = null;
    } else if (!validTaskId(body.assigneeId)) {
      return { ok: false, message: 'Select a valid team member.', fields: ['assigneeId'] };
    } else {
      data.assigneeId = body.assigneeId;
    }
    changed = true;
  }

  if ('dueOn' in body) {
    if (body.dueOn === null || body.dueOn === '') {
      data.dueOn = null;
    } else if (typeof body.dueOn !== 'string' || !validCalendarDate(body.dueOn)) {
      return {
        ok: false,
        message: 'Enter a valid due date in YYYY-MM-DD format.',
        fields: ['dueOn'],
      };
    } else {
      data.dueOn = body.dueOn;
    }
    changed = true;
  }

  if (!changed) {
    return { ok: false, message: 'Provide at least one field to update.', fields: [] };
  }

  return { ok: true, data };
}

export function taskFilterSchema(
  params: URLSearchParams,
): { ok: true; filter: TaskFilter } | { ok: false; message: string; fields: string[] } {
  for (const key of params.keys()) {
    if (!filterKeys.has(key)) {
      return { ok: false, message: 'Unsupported filter parameter.', fields: [key] };
    }
  }

  const filter: TaskFilter = {};
  const status = params.get('status');
  if (status) {
    if (!taskStatuses.includes(status as TaskStatus)) {
      return {
        ok: false,
        message: 'Status filter must be PENDING or COMPLETED.',
        fields: ['status'],
      };
    }
    filter.status = status as TaskStatus;
  }

  const eventId = params.get('eventId');
  if (eventId) {
    if (!validTaskId(eventId)) {
      return { ok: false, message: 'Invalid event filter.', fields: ['eventId'] };
    }
    filter.eventId = eventId;
  }

  const assigneeId = params.get('assigneeId');
  if (assigneeId) {
    if (!validTaskId(assigneeId)) {
      return { ok: false, message: 'Invalid assignee filter.', fields: ['assigneeId'] };
    }
    filter.assigneeId = assigneeId;
  }

  return { ok: true, filter };
}
