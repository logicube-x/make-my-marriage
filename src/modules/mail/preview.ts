import 'server-only';
import { digest } from '@/server/security/credentials';
import { eligibility } from '@/modules/households/invitation';
import type { HouseholdListData } from '@/modules/households/household.types';
import type { TeamFailure } from '@/server/auth/team-route';
import type { InvitationPreview, MailPurpose } from '@/modules/mail/preview.types';

const PURPOSE_COPY: Record<MailPurpose, { subject: (name: string) => string; message: string }> = {
  INVITATION: {
    subject: (name) => 'You’re invited to celebrate ' + name,
    message:
      'With immense joy, we invite you to join us for our wedding celebrations. Your presence would make the occasion even more special.',
  },
  REMINDER: {
    subject: (name) => 'Reminder: Please RSVP for ' + name,
    message:
      'We would love to celebrate with you. Please share your reply for the celebrations listed below so we can plan thoughtfully.',
  },
  UPDATE: {
    subject: (name) => 'Schedule update: ' + name,
    message:
      'We have updated the details for the celebrations listed below. Your existing RSVP remains saved and you can review it anytime using your private link.',
  },
  THANKS: {
    subject: (name) => 'Thank you & wedding photos — ' + name,
    message:
      'Thank you for celebrating with us and making our wedding unforgettable. Browse and download our approved photo albums using the private link below.',
  },
};

export function buildPreview(
  list: HouseholdListData,
  meta: { weddingName: string; details: { date: string } } | null,
  requested: string[],
  eventIds: string[] | null,
  options?: {
    purpose?: MailPurpose;
    sentEventMap?: Map<string, Set<string> | 'ALL'>;
  },
): TeamFailure | { ok: true; data: InvitationPreview } {
  const purpose: MailPurpose = options?.purpose ?? 'INVITATION';
  if (purpose === 'UPDATE' && (!eventIds || !eventIds.length)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'Select at least one affected wedding function for a schedule update.',
    };
  }
  const events = new Map(list.events.map((event) => [event.id, event]));
  if (!meta || eventIds?.some((id) => !events.has(id)))
    return {
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      message: 'The wedding or function is no longer available.',
    };
  const families = new Map(list.items.map((item) => [item.id, item]));
  const recipients: InvitationPreview['recipients'] = [];
  const excluded: InvitationPreview['excluded'] = [];
  for (const id of new Set(requested)) {
    const item = families.get(id);
    if (!item) {
      excluded.push({ id, name: 'Unavailable family', reason: 'No longer available' });
      continue;
    }
    const baseIssue = eligibility(item);
    if (baseIssue || !item.email) {
      excluded.push({ id, name: item.contactName, reason: baseIssue || 'Missing email' });
      continue;
    }

    const assigned = item.replies.flatMap((reply) => {
      const event = events.get(reply.eventId);
      return event && (!eventIds || eventIds.includes(reply.eventId)) ? [{ reply, event }] : [];
    });

    if (!assigned.length) {
      excluded.push({ id, name: item.contactName, reason: 'No assigned functions' });
      continue;
    }

    let functions = assigned.map((entry) => entry.event);
    if (purpose === 'REMINDER') {
      const sent = options?.sentEventMap?.get(id);
      if (!sent) {
        excluded.push({ id, name: item.contactName, reason: 'Invitation not sent yet' });
        continue;
      }
      const sentAssigned = assigned.filter(
        ({ reply }) => sent === 'ALL' || sent.has(reply.eventId),
      );
      if (!sentAssigned.length) {
        excluded.push({ id, name: item.contactName, reason: 'Invitation not sent yet' });
        continue;
      }
      const unanswered = sentAssigned
        .filter(({ reply }) => reply.answer === 'PENDING')
        .map(({ event }) => event);
      if (!unanswered.length) {
        excluded.push({ id, name: item.contactName, reason: 'Already responded' });
        continue;
      }
      functions = unanswered;
    }

    recipients.push({
      id,
      inviteVersion: item.inviteVersion,
      rev: item.rev,
      name: item.contactName,
      email: item.email,
      greeting: item.cardStyle === 'NAMED' ? 'Dear ' + item.contactName + ',' : '',
      functions,
    });
  }
  const weddingName = meta.weddingName === 'Your wedding' ? 'Our wedding' : meta.weddingName;
  const copy = PURPOSE_COPY[purpose];
  const content = {
    eligibleCount: recipients.length,
    recipients,
    excluded,
    weddingName,
    weddingDate: meta.details.date || '',
    timeZone: list.timeZone,
    subject: copy.subject(weddingName),
    message: copy.message,
  };
  // The same reviewed campaign in two tabs (or different selection order) identifies the same send.
  const orderedRecipients =
    recipients.length > 1 ? [...recipients].sort((a, b) => a.id.localeCompare(b.id)) : recipients;
  const orderedExcluded =
    excluded.length > 1 ? [...excluded].sort((a, b) => a.id.localeCompare(b.id)) : excluded;
  const orderedEventIds = eventIds ? [...new Set(eventIds)].sort() : null;
  const stableContent = {
    ...content,
    recipients: orderedRecipients,
    excluded: orderedExcluded,
  };
  const hashInput =
    purpose === 'INVITATION'
      ? [stableContent, orderedEventIds]
      : [purpose, stableContent, orderedEventIds];
  const campaignId = digest(
    JSON.stringify(hashInput, (key, value) => (key === 'rev' ? undefined : value)),
  ).slice(0, 24);
  return {
    ok: true,
    data: {
      campaignId,
      purpose,
      ...(orderedEventIds && { eventIds: orderedEventIds }),
      ...content,
    },
  };
}
