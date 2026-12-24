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

export async function findMembersByWedding(weddingId: string) {
  await connectMongoDB();
  const rows = await Membership.find({ weddingId, role: { $in: ['ADMIN', 'ORGANISER'] } })
    .select('userId role')
    .sort({ _id: 1 })
    .lean();
  return rows.map((row) => ({
    id: row._id.toString(),
    userId: row.userId.toString(),
    role: row.role,
  }));
}

export async function hasMemberInWedding(weddingId: string, memberId: string) {
  await connectMongoDB();
  const count = await Membership.countDocuments({
    _id: memberId,
    weddingId,
    role: { $in: ['ADMIN', 'ORGANISER'] },
  });
  return count === 1;
}
