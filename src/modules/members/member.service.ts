import 'server-only';
import type { ClientSession } from 'mongoose';
import { findUserNames } from '@/modules/auth/auth.service';
import {
  findMembersByWedding,
  hasMemberInWedding,
  insertMembership,
  membershipFor,
} from '@/modules/members/member.repository';
import type { PlanningRole } from '@/modules/onboarding/onboarding.types';

export const currentMembership = membershipFor;
export const memberExistsInWedding = hasMemberInWedding;

export async function listWeddingMembers(weddingId: string) {
  const rows = await findMembersByWedding(weddingId);
  const names = await findUserNames(rows.map((row) => row.userId));
  return rows.map((row) => ({
    id: row.id,
    role: row.role,
    fullName: names.get(row.userId) ?? 'Team member',
  }));
}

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
