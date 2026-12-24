export const eventStatuses = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'] as const;
export type EventStatus = (typeof eventStatuses)[number];

export type GeoPoint = {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
};

export type EventVenue = {
  name?: string;
  address?: string;
  landmark?: string;
  placeId?: string;
  point?: GeoPoint;
};

export type EventVenuePatch = {
  name?: string | null;
  address?: string | null;
  landmark?: string | null;
  placeId?: string | null;
  point?: GeoPoint | null;
};

export type EventSummary = {
  id: string;
  name: string;
  description?: string;
  localDate?: string;
  localTime?: string;
  startsAt?: string;
  venue?: EventVenue;
  status: EventStatus;
  rev: number;
  pendingTaskCount: number;
  invitedCount: number;
  attendingCount: number;
  awaitingCount: number;
  photoCount: number;
};

export type EventListData = {
  dated: EventSummary[];
  undated: EventSummary[];
  timeZone: string;
  counts: {
    total: number;
    dated: number;
    undated: number;
  };
};

export type EventDetailData = {
  event: EventSummary;
  timeZone: string;
  affectedCount: number;
  rsvpSummary: {
    yes: number;
    no: number;
    pending: number;
  };
  tasks: {
    id: string;
    title: string;
    status: 'PENDING' | 'COMPLETED';
    dueOn?: string;
    dueMode: 'NONE' | 'AUTO' | 'MANUAL';
  }[];
};

export type EventVenueInput = {
  name?: string | null;
  address?: string | null;
  landmark?: string | null;
  placeId?: string | null;
  point?: GeoPoint | null;
};

export type EventCreateInput = {
  name: string;
  description?: string;
  localDate?: string;
  localTime?: string;
  venue?: EventVenue;
};

export type EventPatchInput = {
  rev: number;
  name?: string;
  description?: string | null;
  localDate?: string | null;
  localTime?: string | null;
  venue?: EventVenuePatch | null;
};

export type EventFailure = {
  ok: false;
  status: 400 | 401 | 403 | 404 | 409;
  code: string;
  message: string;
  currentRev?: number;
  fields?: string[];
};

export type EventServiceResult<T> = { ok: true; data: T } | EventFailure;
