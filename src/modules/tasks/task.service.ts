import 'server-only';
import { findActiveEventById, findActiveEvents } from '@/modules/events/event.repository';
import { localTodayInZone } from '@/modules/events/event-time';
import { listWeddingMembers, memberExistsInWedding } from '@/modules/members/member.service';
import { promoteWeddingToActive, readWedding } from '@/modules/onboarding/onboarding.repository';
import {
  deleteTaskAtomic,
  findOverdueTasks,
  findTaskById,
  findTasks,
  insertTask,
  updateTaskAtomic,
  type StoredTask,
} from '@/modules/tasks/task.repository';
import {
  isTaskOverdue,
  taskCreateSchema,
  taskFilterSchema,
  taskPatchSchema,
  validTaskId,
} from '@/modules/tasks/task.schema';
import type {
  TaskAlertsData,
  TaskItem,
  TaskListData,
  TaskServiceResult,
} from '@/modules/tasks/task.types';
import type { TeamAccount } from '@/server/auth/session';

async function resolveWeddingScope(account: TeamAccount) {
  if (!account.membership) {
    return {
      ok: false as const,
      status: 403 as const,
      code: 'WEDDING_REQUIRED',
      message: 'Complete wedding setup with a verified account to manage tasks.',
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

function compareTasks(a: StoredTask, b: StoredTask) {
  if (a.status !== b.status) return a.status === 'PENDING' ? -1 : 1;
  const dueA = a.dueOn ?? '9999-99-99';
  const dueB = b.dueOn ?? '9999-99-99';
  if (dueA !== dueB) return dueA.localeCompare(dueB);
  return a.id.localeCompare(b.id);
}

function toTaskItem(
  task: StoredTask,
  eventNames: Map<string, string>,
  memberNames: Map<string, string>,
  today: string,
): TaskItem {
  const eventName = task.eventId ? eventNames.get(task.eventId) : undefined;
  const assigneeName = task.assigneeId ? memberNames.get(task.assigneeId) : undefined;
  return {
    id: task.id,
    title: task.title,
    status: task.status,
    dueMode: task.dueMode,
    ...(task.dueOn && { dueOn: task.dueOn }),
    ...(task.eventId && { eventId: task.eventId }),
    ...(eventName && { eventName }),
    ...(task.assigneeId && { assigneeId: task.assigneeId }),
    ...(assigneeName && { assigneeName }),
    ...(task.completedAt && { completedAt: task.completedAt.toISOString() }),
    overdue: isTaskOverdue(task.status, task.dueOn, today),
  };
}

export async function listTasks(
  account: TeamAccount,
  params: URLSearchParams = new URLSearchParams(),
): Promise<TaskServiceResult<TaskListData>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsedFilter = taskFilterSchema(params);
  if (!parsedFilter.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsedFilter.message,
      fields: parsedFilter.fields,
    };
  }

  const [allTasks, events, members] = await Promise.all([
    findTasks(scope.weddingId),
    findActiveEvents(scope.weddingId),
    listWeddingMembers(scope.weddingId),
  ]);

  const filter = parsedFilter.filter;
  const filteredTasks = allTasks.filter((task) => {
    if (filter.status && task.status !== filter.status) return false;
    if (filter.eventId && task.eventId !== filter.eventId) return false;
    if (filter.assigneeId && task.assigneeId !== filter.assigneeId) return false;
    return true;
  });

  const today = localTodayInZone(scope.timeZone);
  const eventNames = new Map(events.map((item) => [item.id, item.name]));
  const memberNames = new Map(members.map((item) => [item.id, item.fullName]));

  const items = filteredTasks
    .slice()
    .sort(compareTasks)
    .map((task) => toTaskItem(task, eventNames, memberNames, today));

  const pending = allTasks.filter((item) => item.status === 'PENDING').length;
  const completed = allTasks.length - pending;
  const overdue = allTasks.filter((item) => isTaskOverdue(item.status, item.dueOn, today)).length;

  return {
    ok: true,
    data: {
      items,
      events: events.map((item) => ({ id: item.id, name: item.name })),
      members,
      timeZone: scope.timeZone,
      today,
      counts: {
        total: allTasks.length,
        pending,
        completed,
        overdue,
      },
    },
  };
}

export async function listTaskAlerts(account: TeamAccount): Promise<TaskAlertsData | null> {
  if (!account.membership) return null;
  const wedding = await readWedding(account.membership.weddingId);
  if (!wedding) return null;

  const today = localTodayInZone(wedding.timeZone);
  const [overdue, events] = await Promise.all([
    findOverdueTasks(account.membership.weddingId, today),
    findActiveEvents(account.membership.weddingId),
  ]);
  const eventNames = new Map(events.map((item) => [item.id, item.name]));

  return {
    timeZone: wedding.timeZone,
    overdueTasks: overdue.map((task) => {
      const eventName = task.eventId ? eventNames.get(task.eventId) : undefined;
      return {
        id: task.id,
        title: task.title,
        dueOn: task.dueOn ?? '',
        ...(task.eventId && { eventId: task.eventId }),
        ...(eventName && { eventName }),
      };
    }),
  };
}

export async function createTask(
  account: TeamAccount,
  body: Record<string, unknown>,
): Promise<TaskServiceResult<{ task: TaskItem; timeZone: string }>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = taskCreateSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  let eventName: string | undefined;
  if (parsed.data.eventId) {
    const event = await findActiveEventById(scope.weddingId, parsed.data.eventId);
    if (!event) {
      return {
        ok: false,
        status: 404,
        code: 'EVENT_NOT_FOUND',
        message: 'Selected event was not found in this wedding.',
      };
    }
    eventName = event.name;
  }

  let assigneeName: string | undefined;
  if (parsed.data.assigneeId) {
    const members = await listWeddingMembers(scope.weddingId);
    const matched = members.find((item) => item.id === parsed.data.assigneeId);
    if (!matched) {
      return {
        ok: false,
        status: 404,
        code: 'MEMBER_NOT_FOUND',
        message: 'Selected team member was not found in this wedding.',
      };
    }
    assigneeName = matched.fullName;
  }

  const created = await insertTask(scope.weddingId, {
    title: parsed.data.title,
    ...(parsed.data.eventId && { eventId: parsed.data.eventId }),
    ...(parsed.data.assigneeId && { assigneeId: parsed.data.assigneeId }),
    ...(parsed.data.dueOn && { dueOn: parsed.data.dueOn }),
    dueMode: parsed.data.dueOn ? 'MANUAL' : 'NONE',
  });

  const today = localTodayInZone(scope.timeZone);
  return {
    ok: true,
    data: {
      task: toTaskItem(
        created,
        new Map(eventName && created.eventId ? [[created.eventId, eventName]] : []),
        new Map(assigneeName && created.assigneeId ? [[created.assigneeId, assigneeName]] : []),
        today,
      ),
      timeZone: scope.timeZone,
    },
  };
}

export async function updateTask(
  account: TeamAccount,
  taskId: string,
  body: Record<string, unknown>,
): Promise<TaskServiceResult<{ task: TaskItem; timeZone: string }>> {
  if (!validTaskId(taskId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid task identifier.' };
  }
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = taskPatchSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const existing = await findTaskById(scope.weddingId, taskId);
  if (!existing) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Task not found.' };
  }

  if (parsed.data.eventId) {
    const event = await findActiveEventById(scope.weddingId, parsed.data.eventId);
    if (!event) {
      return {
        ok: false,
        status: 404,
        code: 'EVENT_NOT_FOUND',
        message: 'Selected event was not found in this wedding.',
      };
    }
  }

  if (parsed.data.assigneeId) {
    const validMember = await memberExistsInWedding(scope.weddingId, parsed.data.assigneeId);
    if (!validMember) {
      return {
        ok: false,
        status: 404,
        code: 'MEMBER_NOT_FOUND',
        message: 'Selected team member was not found in this wedding.',
      };
    }
  }

  const set: Record<string, unknown> = {};
  const unset: Record<string, 1> = {};

  if (parsed.data.title !== undefined) set.title = parsed.data.title;

  if ('eventId' in parsed.data) {
    if (parsed.data.eventId === null) unset.eventId = 1;
    else set.eventId = parsed.data.eventId;
  }

  if ('assigneeId' in parsed.data) {
    if (parsed.data.assigneeId === null) unset.assigneeId = 1;
    else set.assigneeId = parsed.data.assigneeId;
  }

  if ('dueOn' in parsed.data) {
    if (parsed.data.dueOn === null) {
      set.dueMode = 'NONE';
      unset.dueOn = 1;
    } else {
      set.dueMode = 'MANUAL';
      set.dueOn = parsed.data.dueOn;
    }
  }

  if (parsed.data.status !== undefined) {
    set.status = parsed.data.status;
    if (parsed.data.status === 'COMPLETED') {
      if (existing.status !== 'COMPLETED') set.completedAt = new Date();
    } else {
      unset.completedAt = 1;
    }
  }

  const updated = await updateTaskAtomic(scope.weddingId, taskId, { set, unset });
  if (!updated) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Task not found.' };
  }

  const [events, members] = await Promise.all([
    findActiveEvents(scope.weddingId),
    listWeddingMembers(scope.weddingId),
  ]);

  if (updated.status === 'COMPLETED' && scope.state === 'DRAFT' && events.length > 0) {
    await promoteWeddingToActive(scope.weddingId);
  }

  const today = localTodayInZone(scope.timeZone);
  return {
    ok: true,
    data: {
      task: toTaskItem(
        updated,
        new Map(events.map((item) => [item.id, item.name])),
        new Map(members.map((item) => [item.id, item.fullName])),
        today,
      ),
      timeZone: scope.timeZone,
    },
  };
}

export async function removeTask(
  account: TeamAccount,
  taskId: string,
): Promise<TaskServiceResult<null>> {
  if (!validTaskId(taskId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid task identifier.' };
  }
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const deleted = await deleteTaskAtomic(scope.weddingId, taskId);
  if (!deleted) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Task not found.' };
  }
  return { ok: true, data: null };
}
