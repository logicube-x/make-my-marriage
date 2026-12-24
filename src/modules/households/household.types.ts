export const cardStyles = ['GENERAL', 'NAMED'] as const;
export type CardStyle = (typeof cardStyles)[number];

export const rsvpAnswers = ['PENDING', 'YES', 'NO'] as const;
export type RsvpAnswer = (typeof rsvpAnswers)[number];

export type GuestReplyChoice = 'YES' | 'NO';

export type HouseholdReplyItem = {
  eventId: string;
  eventName: string;
  answer: RsvpAnswer;
  rev: number;
  answeredAt?: string;
};

export type HouseholdItem = {
  id: string;
  contactName: string;
  email?: string;
  cardStyle: CardStyle;
  inviteVersion: number;
  rev: number;
  hasActiveLink: boolean;
  replies: HouseholdReplyItem[];
};

export type HouseholdCounts = {
  total: number;
  yes: number;
  no: number;
  pending: number;
};

export type HouseholdEventOption = {
  id: string;
  name: string;
  localDate?: string;
  localTime?: string;
  venueName?: string;
};

export type HouseholdListData = {
  items: HouseholdItem[];
  events: HouseholdEventOption[];
  timeZone: string;
  counts: HouseholdCounts;
};

export type HouseholdCreateInput = {
  contactName: string;
  email?: string;
  cardStyle: CardStyle;
  eventIds: string[];
};

export type HouseholdPatchInput = {
  rev: number;
  contactName?: string;
  email?: string | null;
  cardStyle?: CardStyle;
  eventIds?: string[];
};

export type HouseholdFilter = {
  q?: string;
  eventId?: string;
  answer?: RsvpAnswer;
};

export type GuestInvitationEvent = {
  eventId: string;
  name: string;
  description?: string;
  localDate?: string;
  localTime?: string;
  venue?: {
    name?: string;
    address?: string;
    landmark?: string;
    point?: { type: 'Point'; coordinates: [number, number] };
  };
  answer: RsvpAnswer;
  rev: number;
  answeredAt?: string;
};

export type GuestInvitationData = {
  couple: { brideName?: string; groomName?: string };
  weddingDate?: string;
  timeZone: string;
  cardStyle: CardStyle;
  contactName?: string;
  events: GuestInvitationEvent[];
};

export type HouseholdFailure = {
  ok: false;
  status: 400 | 401 | 403 | 404 | 409 | 429;
  code: string;
  message: string;
  currentRev?: number;
  currentAnswer?: RsvpAnswer;
  fields?: string[];
};

export type HouseholdServiceResult<T> = { ok: true; data: T } | HouseholdFailure;
