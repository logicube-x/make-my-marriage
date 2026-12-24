export const taskStatuses = ['PENDING', 'COMPLETED'] as const;
export type TaskStatus = (typeof taskStatuses)[number];

export const taskDueModes = ['NONE', 'AUTO', 'MANUAL'] as const;
export type TaskDueMode = (typeof taskDueModes)[number];

export type TaskItem = {
  id: string;
  title: string;
  status: TaskStatus;
  dueMode: TaskDueMode;
  dueOn?: string;
  eventId?: string;
  eventName?: string;
  assigneeId?: string;
  assigneeName?: string;
  completedAt?: string;
  overdue: boolean;
};

export type TaskEventOption = {
  id: string;
  name: string;
};

export type TaskMemberOption = {
  id: string;
  fullName: string;
  role: 'ADMIN' | 'ORGANISER';
};

export type TaskListData = {
  items: TaskItem[];
  events: TaskEventOption[];
  members: TaskMemberOption[];
  timeZone: string;
  today: string;
  counts: {
    total: number;
    pending: number;
    completed: number;
    overdue: number;
  };
};

export type TaskAlertItem = {
  id: string;
  title: string;
  dueOn: string;
  eventId?: string;
  eventName?: string;
};

export type TaskAlertsData = {
  overdueTasks: TaskAlertItem[];
  timeZone: string;
};

export type TaskCreateInput = {
  title: string;
  eventId?: string;
  assigneeId?: string;
  dueOn?: string;
};

export type TaskPatchInput = {
  title?: string;
  status?: TaskStatus;
  eventId?: string | null;
  assigneeId?: string | null;
  dueOn?: string | null;
};

export type TaskFilter = {
  status?: TaskStatus;
  eventId?: string;
  assigneeId?: string;
};

export type TaskFailure = {
  ok: false;
  status: 400 | 401 | 403 | 404 | 409;
  code: string;
  message: string;
  fields?: string[];
};

export type TaskServiceResult<T> = { ok: true; data: T } | TaskFailure;
