import 'server-only';
import type { ClientSession } from 'mongoose';
import { insertMembership, membershipFor } from '@/modules/members/member.repository';
import type { PlanningRole } from '@/modules/onboarding/onboarding.types';

export const currentMembership = membershipFor;

export function addFounder(
  userId: string,
  weddingId: string,
  creator: PlanningRole,
  session: ClientSession,
) {
  return insertMembership(
    userId,
    weddingId,
    creator === 'RELATIVE' ? 'ADMIN' : 'ORGANISER',
    session,
  );
}
