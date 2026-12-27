import 'server-only';
import { Types, type ClientSession } from 'mongoose';
import { AccessGrant } from '@/modules/access/access-grant.model';
import { Household } from '@/modules/households/household.model';
import type {
  CardStyle,
  GuestReplyChoice,
  HouseholdFilter,
  RsvpAnswer,
} from '@/modules/households/household.types';
import { revokeGuestSessionsForGrants } from '@/server/auth/guest-session';
import { connectMongoDB } from '@/server/mongodb';

export type StoredReply = {
  eventId: string;
  answer: RsvpAnswer;
  rev: number;
  answeredAt?: Date;
};

export type StoredHousehold = {
  id: string;
  contactName: string;
  email?: string;
  cardStyle: CardStyle;
  inviteVersion: number;
  rev: number;
  replies: StoredReply[];
};

function mapHousehold(doc: {
  _id: { toString(): string };
  contactName: string;
  email?: string | null;
  cardStyle: CardStyle;
  inviteVersion: number;
  rev?: number | null;
  replies: {
    eventId: { toString(): string };
    answer: RsvpAnswer;
    rev: number;
    answeredAt?: Date | null;
  }[];
}): StoredHousehold {
  return {
    id: doc._id.toString(),
    contactName: doc.contactName,
    ...(doc.email && { email: doc.email }),
    cardStyle: doc.cardStyle,
    inviteVersion: doc.inviteVersion,
    rev: doc.rev ?? 0,
    replies: doc.replies.map((reply) => ({
      eventId: reply.eventId.toString(),
      answer: reply.answer,
      rev: reply.rev,
      ...(reply.answeredAt && { answeredAt: reply.answeredAt }),
    })),
  };
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function findHouseholds(
  weddingId: string,
  filter?: HouseholdFilter,
): Promise<StoredHousehold[]> {
  await connectMongoDB();
  const query: Record<string, unknown> = { weddingId };
  if (filter?.q) {
    query.nameKey = { $regex: escapeRegex(filter.q), $options: 'i' };
  }
  if (filter?.eventId && filter?.answer) {
    query.replies = {
      $elemMatch: { eventId: new Types.ObjectId(filter.eventId), answer: filter.answer },
    };
  } else if (filter?.eventId) {
    query['replies.eventId'] = new Types.ObjectId(filter.eventId);
  } else if (filter?.answer) {
    query['replies.answer'] = filter.answer;
  }

  const docs = await Household.find(query)
    .select('contactName email cardStyle inviteVersion rev replies')
    .sort({ nameKey: 1, _id: 1 })
    .lean();
  return docs.map(mapHousehold);
}

export async function findHouseholdById(
  weddingId: string,
  householdId: string,
  session?: ClientSession,
): Promise<StoredHousehold | null> {
  await connectMongoDB();
  const doc = await Household.findOne({ _id: householdId, weddingId })
    .select('contactName email cardStyle inviteVersion rev replies')
    .session(session ?? null)
    .lean();
  return doc ? mapHousehold(doc) : null;
}

export async function insertHousehold(
  weddingId: string,
  fields: {
    contactName: string;
    nameKey: string;
    email?: string;
    cardStyle: CardStyle;
    eventIds: string[];
  },
): Promise<StoredHousehold> {
  await connectMongoDB();
  const created = await Household.create({
    weddingId,
    contactName: fields.contactName,
    nameKey: fields.nameKey,
    ...(fields.email && { email: fields.email }),
    cardStyle: fields.cardStyle,
    inviteVersion: 1,
    replies: fields.eventIds.map((eventId) => ({
      eventId: new Types.ObjectId(eventId),
      answer: 'PENDING',
      rev: 0,
    })),
  });
  return mapHousehold(created);
}

export async function updateHouseholdAtomic(
  weddingId: string,
  householdId: string,
  expectedRev: number,
  updates: {
    set: Record<string, unknown>;
    unset: Record<string, 1>;
  },
): Promise<StoredHousehold | null> {
  await connectMongoDB();
  const updateDoc: Record<string, unknown> = { $inc: { rev: 1 } };
  if (Object.keys(updates.set).length) updateDoc.$set = updates.set;
  if (Object.keys(updates.unset).length) updateDoc.$unset = updates.unset;

  const revFilter =
    expectedRev === 0 ? { $or: [{ rev: 0 }, { rev: { $exists: false } }] } : { rev: expectedRev };

  const updated = await Household.findOneAndUpdate(
    { _id: householdId, weddingId, ...revFilter },
    updateDoc,
    { returnDocument: 'after', runValidators: true },
  )
    .select('contactName email cardStyle inviteVersion rev replies')
    .lean();
  return updated ? mapHousehold(updated) : null;
}

export async function findActiveLinkHouseholdIds(weddingId: string): Promise<Set<string>> {
  await connectMongoDB();
  const now = new Date();
  const rows = await AccessGrant.find({
    weddingId,
    kind: 'FAMILY',
    revokedAt: null,
    expiresAt: { $gt: now },
    householdId: { $type: 'objectId' },
  })
    .select('householdId')
    .lean();
  return new Set(rows.flatMap((row) => (row.householdId ? [row.householdId.toString()] : [])));
}

export async function revokeFamilyGrantsForHousehold(
  weddingId: string,
  householdId: string,
  session: ClientSession,
) {
  const existing = await AccessGrant.find({
    weddingId,
    householdId,
    kind: 'FAMILY',
    revokedAt: null,
  })
    .select('_id')
    .session(session)
    .lean();

  if (existing.length) {
    const grantIds = existing.map((item) => item._id.toString());
    await AccessGrant.updateMany(
      { _id: { $in: existing.map((item) => item._id) } },
      { $set: { revokedAt: new Date() } },
      { session },
    );
    await revokeGuestSessionsForGrants(grantIds, session);
  }
}

export async function replaceFamilyGrantInTransaction(
  weddingId: string,
  householdId: string,
  tokenDigest: string,
  expiresAt: Date,
  session: ClientSession,
): Promise<number | null> {
  const bumped = await Household.findOneAndUpdate(
    { _id: householdId, weddingId },
    { $inc: { inviteVersion: 1 } },
    { session, returnDocument: 'after' },
  )
    .select('inviteVersion')
    .lean();
  if (!bumped) return null;

  await revokeFamilyGrantsForHousehold(weddingId, householdId, session);
  await AccessGrant.create(
    [
      {
        weddingId,
        householdId,
        inviteVersion: bumped.inviteVersion,
        tokenDigest,
        kind: 'FAMILY',
        allowUpload: false,
        expiresAt,
      },
    ],
    { session },
  );
  return bumped.inviteVersion;
}

export async function deleteHouseholdById(
  weddingId: string,
  householdId: string,
  session: ClientSession,
): Promise<boolean> {
  await revokeFamilyGrantsForHousehold(weddingId, householdId, session);
  const result = await Household.deleteOne({ _id: householdId, weddingId }, { session });
  return result.deletedCount === 1;
}

export async function aggregateRsvpCountsByEvent(
  weddingId: string,
): Promise<Map<string, { yes: number; no: number; pending: number }>> {
  await connectMongoDB();
  const rows = await Household.aggregate<{
    _id: { eventId: Types.ObjectId; answer: RsvpAnswer };
    count: number;
  }>([
    { $match: { weddingId: new Types.ObjectId(weddingId) } },
    { $unwind: '$replies' },
    {
      $group: {
        _id: { eventId: '$replies.eventId', answer: '$replies.answer' },
        count: { $sum: 1 },
      },
    },
  ]);

  const map = new Map<string, { yes: number; no: number; pending: number }>();
  for (const row of rows) {
    const key = row._id.eventId.toString();
    const bucket = map.get(key) ?? { yes: 0, no: 0, pending: 0 };
    if (row._id.answer === 'YES') bucket.yes += row.count;
    else if (row._id.answer === 'NO') bucket.no += row.count;
    else bucket.pending += row.count;
    map.set(key, bucket);
  }
  return map;
}

export async function findActiveFamilyGrantByDigest(tokenDigest: string) {
  await connectMongoDB();
  const now = new Date();
  const grant = await AccessGrant.findOne({
    tokenDigest,
    kind: { $in: ['FAMILY', 'STREAM'] },
    revokedAt: null,
    expiresAt: { $gt: now },
  }).lean();
  if (!grant) return null;
  if (grant.kind === 'STREAM') {
    return {
      kind: 'STREAM' as const,
      id: grant._id.toString(),
      weddingId: grant.weddingId.toString(),
      expiresAt: grant.expiresAt,
    };
  }
  if (!grant.householdId || grant.inviteVersion == null) return null;
  return {
    kind: 'FAMILY' as const,
    id: grant._id.toString(),
    weddingId: grant.weddingId.toString(),
    householdId: grant.householdId.toString(),
    inviteVersion: grant.inviteVersion,
    expiresAt: grant.expiresAt,
  };
}

export async function updateGuestReplyAtomic(
  weddingId: string,
  householdId: string,
  inviteVersion: number,
  eventId: string,
  answer: GuestReplyChoice,
  expectedRev: number,
) {
  await connectMongoDB();
  const now = new Date();
  const updated = await Household.findOneAndUpdate(
    {
      _id: householdId,
      weddingId,
      inviteVersion,
      replies: {
        $elemMatch: {
          eventId: new Types.ObjectId(eventId),
          rev: expectedRev,
          answer: { $ne: answer },
        },
      },
    },
    {
      $set: {
        'replies.$.answer': answer,
        'replies.$.answeredAt': now,
      },
      $inc: {
        'replies.$.rev': 1,
      },
    },
    { returnDocument: 'after', runValidators: true },
  )
    .select('replies')
    .lean();

  if (!updated) return null;
  const entry = updated.replies.find((item) => item.eventId.toString() === eventId);
  if (!entry) return null;
  return {
    eventId,
    answer: entry.answer,
    rev: entry.rev,
    ...(entry.answeredAt && { answeredAt: entry.answeredAt.toISOString() }),
  };
}

// An email grant shares the current version so manual replacement revokes it too.
export async function addEmailGrant(
  weddingId: string,
  householdId: string,
  inviteVersion: number,
  email: string,
  rev: number,
  tokenDigest: string,
  expiresAt: Date,
  session: ClientSession,
) {
  const family = await Household.findOneAndUpdate(
    {
      _id: householdId,
      weddingId,
      inviteVersion,
      email,
      ...(rev === 0 ? { $or: [{ rev: 0 }, { rev: { $exists: false } }] } : { rev }),
    },
    { $set: { updatedAt: new Date() } },
    { session },
  );
  if (!family) return false;
  await AccessGrant.create(
    [{ weddingId, householdId, inviteVersion, tokenDigest, expiresAt, kind: 'FAMILY' }],
    { session },
  );
  return true;
}

export async function revokeEmailGrant(
  weddingId: string,
  householdId: string,
  tokenDigest: string,
) {
  await AccessGrant.updateOne(
    { weddingId, householdId, tokenDigest, kind: 'FAMILY' },
    { $set: { revokedAt: new Date() } },
  );
}
