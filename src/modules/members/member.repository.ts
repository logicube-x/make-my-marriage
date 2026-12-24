import 'server-only';
import type { ClientSession } from 'mongoose';
import { AccessGrant } from '@/modules/access/access-grant.model';
import { Membership } from '@/modules/members/member.model';
import type { TeamRole } from '@/modules/members/member.types';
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
  role: TeamRole,
  session: ClientSession,
) {
  await new Membership({ userId, weddingId, role }).save({ session });
}

export async function findMembersByWedding(weddingId: string, session?: ClientSession) {
  await connectMongoDB();
  const rows = await Membership.find({ weddingId, role: { $in: ['ADMIN', 'ORGANISER'] } })
    .select('userId role')
    .sort({ _id: 1 })
    .session(session ?? null)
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

export async function deleteMembershipById(
  weddingId: string,
  memberId: string,
  session: ClientSession,
) {
  const result = await Membership.deleteOne({ _id: memberId, weddingId }, { session });
  return result.deletedCount === 1;
}

export async function insertTeamInvite(
  fields: {
    weddingId: string;
    tokenDigest: string;
    recipientEmail: string;
    invitedRole: TeamRole;
    expiresAt: Date;
  },
  session?: ClientSession,
) {
  await connectMongoDB();
  // Supersede any older pending invite to the same email inside this wedding.
  await AccessGrant.updateMany(
    {
      weddingId: fields.weddingId,
      kind: 'TEAM_INVITE',
      recipientEmail: fields.recipientEmail,
      usedAt: null,
      revokedAt: null,
    },
    { $set: { revokedAt: new Date() } },
    session ? { session } : undefined,
  );
  const [created] = await AccessGrant.create(
    [
      {
        ...fields,
        kind: 'TEAM_INVITE',
        allowUpload: false,
      },
    ],
    session ? { session } : undefined,
  );
  if (!created) throw new Error('Could not create team invite.');
  return {
    id: created._id.toString(),
    recipientEmail: fields.recipientEmail,
    invitedRole: fields.invitedRole,
    expiresAt: fields.expiresAt,
  };
}

export async function findPendingTeamInvites(weddingId: string) {
  await connectMongoDB();
  const now = new Date();
  const rows = await AccessGrant.find({
    weddingId,
    kind: 'TEAM_INVITE',
    usedAt: null,
    revokedAt: null,
    expiresAt: { $gt: now },
  })
    .select('recipientEmail invitedRole expiresAt')
    .sort({ _id: -1 })
    .lean();
  return rows.flatMap((row) => {
    if (!row.recipientEmail || !row.invitedRole) return [];
    return [
      {
        id: row._id.toString(),
        recipientEmail: row.recipientEmail,
        invitedRole: row.invitedRole,
        expiresAt: row.expiresAt,
      },
    ];
  });
}

export async function revokeTeamInviteById(
  weddingId: string,
  inviteId: string,
  session?: ClientSession,
) {
  await connectMongoDB();
  const result = await AccessGrant.updateOne(
    {
      _id: inviteId,
      weddingId,
      kind: 'TEAM_INVITE',
      usedAt: null,
      revokedAt: null,
    },
    { $set: { revokedAt: new Date() } },
    session ? { session } : undefined,
  );
  return result.matchedCount === 1;
}

export async function findActiveTeamInviteByDigest(tokenDigest: string, session: ClientSession) {
  const grant = await AccessGrant.findOne({
    tokenDigest,
    kind: 'TEAM_INVITE',
    usedAt: null,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .session(session)
    .lean();
  if (!grant || !grant.recipientEmail || !grant.invitedRole) return null;
  return {
    id: grant._id.toString(),
    weddingId: grant.weddingId.toString(),
    recipientEmail: grant.recipientEmail,
    invitedRole: grant.invitedRole,
  };
}

export async function consumeTeamInvite(inviteId: string, session: ClientSession) {
  const result = await AccessGrant.updateOne(
    {
      _id: inviteId,
      kind: 'TEAM_INVITE',
      usedAt: null,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { $set: { usedAt: new Date() } },
    { session },
  );
  return result.modifiedCount === 1;
}
