import { cleanEmail } from '@/modules/households/household.schema';
import type { HouseholdItem } from '@/modules/households/household.types';

export function eligibility(family: HouseholdItem) {
  if (!family.email) return 'Missing email';
  if (!cleanEmail(family.email)) return 'Invalid email';
  if (!family.replies.length) return 'No functions';
  return null;
}

export function responseLabel(family: HouseholdItem, eventId?: string) {
  const replies = eventId
    ? family.replies.filter((reply) => reply.eventId === eventId)
    : family.replies;
  if (!replies.length) return 'No functions';
  const pending = replies.filter((reply) => reply.answer === 'PENDING').length;
  if (pending === replies.length) return 'Awaiting response';
  if (pending) return 'Partially responded';
  const attending = replies.filter((reply) => reply.answer === 'YES').length;
  if (!attending) return 'Not attending';
  return attending === replies.length ? 'Attending' : 'Mixed replies';
}
