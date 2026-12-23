import 'server-only';
import type { ClientSession } from 'mongoose';
import { Membership } from '@/modules/members/member.model';
import { connectMongoDB } from '@/server/mongodb';

export async function membershipFor(userId: string, session?: ClientSession) {
  await connectMongoDB();
  const member = await Membership.findOne({ userId, role: { $in: ['ADMIN', 'ORGANISER'] } })
    .session(session ?? null)
    .lean();
  return member ? { weddingId: member.weddingId.toString(), role: member.role } : null;
}

export async function insertMembership(
  userId: string,
  weddingId: string,
  role: 'ADMIN' | 'ORGANISER',
  session: ClientSession,
) {
  await new Membership({ userId, weddingId, role }).save({ session });
}
