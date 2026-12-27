import 'server-only';
import { digest } from '@/server/security/credentials';
import { eligibility } from '@/modules/households/invitation';
import type { HouseholdListData } from '@/modules/households/household.types';
import type { TeamFailure } from '@/server/auth/team-route';
import type { InvitationPreview } from '@/modules/mail/preview.types';

export function buildPreview(
  list: HouseholdListData,
  meta: { weddingName: string; details: { date: string } } | null,
  requested: string[],
  eventIds: string[] | null,
): TeamFailure | { ok: true; data: InvitationPreview } {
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
    const functions = item.replies.flatMap(({ eventId }) => {
      const event = events.get(eventId);
      return event && (!eventIds || eventIds.includes(eventId)) ? [event] : [];
    });
    const reason = eligibility(item) || (!functions.length ? 'No assigned functions' : null);
    if (reason || !item.email) {
      excluded.push({ id, name: item.contactName, reason: reason || 'Missing email' });
      continue;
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
  const content = {
    eligibleCount: recipients.length,
    recipients,
    excluded,
    weddingName,
    weddingDate: meta.details.date || '',
    timeZone: list.timeZone,
    subject: 'You’re invited to celebrate ' + weddingName,
    message:
      'With immense joy, we invite you to join us for our wedding celebrations. Your presence would make the occasion even more special.',
  };
  // The same reviewed invitation in two tabs (or different selection order) identifies the same send.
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
  const campaignId = digest(
    JSON.stringify([stableContent, orderedEventIds], (key, value) =>
      key === 'rev' ? undefined : value,
    ),
  ).slice(0, 24);
  return { ok: true, data: { campaignId, ...content } };
}
