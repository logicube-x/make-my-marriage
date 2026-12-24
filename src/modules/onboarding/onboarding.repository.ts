import 'server-only';
import type { ClientSession } from 'mongoose';
import { Wedding, type Plan } from '@/modules/onboarding/onboarding.model';
import { connectMongoDB } from '@/server/mongodb';

type Deadlines = { contactsEndAt: Date; galleryEndAt: Date } | null;

export async function readWedding(weddingId: string) {
  await connectMongoDB();
  return Wedding.findOne({ _id: weddingId, state: { $in: ['DRAFT', 'ACTIVE'] } }).lean();
}

export async function promoteWeddingToActive(weddingId: string) {
  await connectMongoDB();
  await Wedding.updateOne({ _id: weddingId, state: 'DRAFT' }, { $set: { state: 'ACTIVE' } });
}

export async function bumpTeamRev(weddingId: string, session: ClientSession) {
  const result = await Wedding.updateOne(
    { _id: weddingId, state: { $in: ['DRAFT', 'ACTIVE'] } },
    { $inc: { teamRev: 1 } },
    { session },
  );
  return result.matchedCount === 1;
}

export async function insertWedding(plan: Plan, deadlines: Deadlines, session: ClientSession) {
  const wedding = await new Wedding({ ...plan, ...deadlines }).save({ session });
  return wedding._id.toString();
}

export async function updateWedding(
  weddingId: string,
  rev: number,
  plan: Plan,
  deadlines: Deadlines,
  session: ClientSession,
) {
  const { couple, weddingDate, timeZone, undecided, selection, tradition } = plan;
  const result = await Wedding.updateOne(
    { _id: weddingId, state: { $in: ['DRAFT', 'ACTIVE'] }, rev },
    {
      $set: { couple, timeZone, undecided, weddingDate, selection, tradition, ...deadlines },
      $unset: {
        ...(!weddingDate && { weddingDate: 1, contactsEndAt: 1, galleryEndAt: 1 }),
        ...(!selection && { selection: 1 }),
        ...(!tradition && { tradition: 1 }),
      },
      $inc: { rev: 1 },
    },
    { session, runValidators: true },
  );
  return result.matchedCount === 1;
}
