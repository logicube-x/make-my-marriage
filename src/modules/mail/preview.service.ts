import 'server-only';
import { isEventOnLocalDay } from '@/modules/events/event-time';
import { findActiveEvents } from '@/modules/events/event.repository';
import { getSentInvitationEventsByHousehold } from '@/modules/mail/mail.repository';
import { invitationSender } from '@/modules/mail/sender';
import { validHouseholdId } from '@/modules/households/household.schema';
import { listHouseholds } from '@/modules/households/household.service';
import { buildPreview } from '@/modules/mail/preview';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import type { TeamAccount } from '@/server/auth/session';
import type { TeamFailure } from '@/server/auth/team-route';
import {
  mailPurposes,
  type InvitationPreview,
  type MailPurpose,
} from '@/modules/mail/preview.types';

function ids(value: unknown): string[] | null {
  return Array.isArray(value) && value.length > 0 && value.every(validHouseholdId) ? value : null;
}

export function isMailPurpose(value: unknown): value is MailPurpose {
  return typeof value === 'string' && (mailPurposes as readonly string[]).includes(value);
}

/**
 * Live-day schedule updates require ADMIN permission when any selected function
 * is happening today (in the wedding time zone) or is currently IN_PROGRESS.
 */
export async function ensureUpdatePermission(
  account: TeamAccount,
  eventIds: string[],
  timeZone: string,
): Promise<TeamFailure | null> {
  const weddingId = account.membership?.weddingId;
  if (!weddingId || !eventIds.length) return null;
  if (account.membership?.role === 'ADMIN') return null;

  const events = await findActiveEvents(weddingId);
  const selectedSet = new Set(eventIds);
  const touchesLiveEvent = events.some(
    (event) =>
      selectedSet.has(event.id) &&
      (event.status === 'IN_PROGRESS' || isEventOnLocalDay(event.localDate, timeZone)),
  );
  if (!touchesLiveEvent) return null;

  return {
    ok: false,
    status: 403,
    code: 'ADMIN_ONLY',
    message: 'Only Admins can send schedule updates for events happening today or in progress.',
  };
}

export async function previewInvitations(
  account: TeamAccount,
  body: Record<string, unknown>,
): Promise<TeamFailure | { ok: true; data: InvitationPreview }> {
  const requested = ids(body.householdIds);
  const eventIds = ids(body.eventIds);
  if (
    !isMailPurpose(body.purpose) ||
    body.purpose === 'THANKS' ||
    !requested ||
    ('eventIds' in body && !eventIds) ||
    Object.keys(body).some((key) => !['householdIds', 'purpose', 'eventIds'].includes(key))
  ) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'Check the selected families and functions.',
    };
  }
  const purpose = body.purpose;
  if (purpose === 'UPDATE' && !eventIds) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'Select at least one affected wedding function for a schedule update.',
    };
  }

  const [result, meta, sentEventMap] = await Promise.all([
    listHouseholds(account),
    readWorkspaceMeta(account),
    purpose === 'REMINDER' && account.membership
      ? getSentInvitationEventsByHousehold(account.membership.weddingId)
      : Promise.resolve(undefined),
  ]);
  if (!result.ok) return result;

  if (purpose === 'UPDATE' && eventIds && meta) {
    const denied = await ensureUpdatePermission(account, eventIds, meta.details.timeZone);
    if (denied) return denied;
  }

  const preview = buildPreview(result.data, meta, requested, eventIds, {
    purpose,
    ...(sentEventMap && { sentEventMap }),
  });
  if (preview.ok) preview.data.provider = invitationSender(account)?.provider ?? null;
  return preview;
}
