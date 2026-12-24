import type { EventStatus, EventSummary } from '@/modules/events/event.types';

export type DayScheduleData = {
  date: string;
  today: string;
  timeZone: string;
  weddingDate: string | null;
  availableDates: string[];
  events: EventSummary[];
  counts: {
    total: number;
    scheduled: number;
    inProgress: number;
    completed: number;
  };
  updatedAt: string;
};

export type DayEventPatchInput = {
  rev: number;
  status?: EventStatus;
  localDate?: string;
  localTime?: string;
};

export type DayEventPatchResult = {
  event: EventSummary;
  affectedCount: number;
  timeZone: string;
  updatedAt: string;
};

export type DayFailure = {
  ok: false;
  status: 400 | 401 | 403 | 404 | 409 | 429;
  code: string;
  message: string;
  currentRev?: number;
  fields?: string[];
};

export type DayServiceResult<T> = { ok: true; data: T } | DayFailure;
