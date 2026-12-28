import 'server-only';
import type { ClientSession } from 'mongoose';
import { bumpSessionVersion, findUserEmails, findUserNames } from '@/modules/auth/auth.service';
import {
  consumeTeamInvite,
  deleteMembershipById,
  findActiveTeamInviteByDigest,
  findMembersByWedding,
  findPendingTeamInvites,
  hasMemberInWedding,
  insertMembership,
  insertTeamInvite,
  membershipFor,
  revokeTeamInviteById,
} from '@/modules/members/member.repository';
import {
  acceptInviteSchema,
  inviteCreateSchema,
  validMemberId,
} from '@/modules/members/member.schema';
import type {
  TeamInviteItem,
  TeamListData,
  TeamRole,
  TeamServiceResult,
} from '@/modules/members/member.types';
import type { PlanningRole } from '@/modules/onboarding/onboarding.types';
import { bumpTeamRev, readWedding } from '@/modules/onboarding/onboarding.repository';
import { unassignTasksForMember } from '@/modules/tasks/task.repository';
import {
  revokeAllUserSessions,
  rotateForMembership,
  type TeamAccount,
} from '@/server/auth/session';
import {
  sendTeamInviteEmail,
  type TeamInviteEmailStatus,
} from '@/server/integrations/resend/team-invite';
import { connectMongoDB } from '@/server/mongodb';
import { digest, token } from '@/server/security/credentials';

const inviteTtlMs = 7 * 24 * 60 * 60 * 1000;

export const currentMembership = membershipFor;
export const memberExistsInWedding = hasMemberInWedding;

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

export function canManageTeamFor(role: TeamRole, organiserCount: number) {
  return role === 'ORGANISER' || organiserCount === 0;
}

export async function listWeddingMembers(weddingId: string) {
  const rows = await findMembersByWedding(weddingId);
  const names = await findUserNames(rows.map((row) => row.userId));
  return rows.map((row) => ({
    id: row.id,
    role: row.role,
    fullName: names.get(row.userId) ?? 'Team member',
  }));
}

export async function listTeam(account: TeamAccount): Promise<TeamServiceResult<TeamListData>> {
  if (!account.membership) {
    return {
      ok: false,
      status: 403,
      code: 'WEDDING_REQUIRED',
      message: 'Complete wedding setup with a verified account to view the team.',
    };
  }
  const weddingId = account.membership.weddingId;
  const rows = await findMembersByWedding(weddingId);
  const names = await findUserNames(rows.map((row) => row.userId));
  const organiserCount = rows.filter((row) => row.role === 'ORGANISER').length;
  const canManageTeam = canManageTeamFor(account.membership.role, organiserCount);
  const invites = canManageTeam
    ? (await findPendingTeamInvites(weddingId)).map((invite) => ({
        id: invite.id,
        recipientEmail: invite.recipientEmail,
        invitedRole: invite.invitedRole,
        expiresAt: invite.expiresAt.toISOString(),
      }))
    : [];

  return {
    ok: true,
    data: {
      members: rows.map((row) => ({
        id: row.id,
        fullName: names.get(row.userId) ?? 'Team member',
        role: row.role,
        isSelf: row.userId === account.user.id,
      })),
      invites,
      canManageTeam,
      organiserCount,
      currentRole: account.membership.role,
    },
  };
}

export async function inviteTeamMember(
  account: TeamAccount,
  body: Record<string, unknown>,
  origin: string,
): Promise<
  TeamServiceResult<{
    invite: TeamInviteItem;
    inviteUrl: string;
    emailStatus: TeamInviteEmailStatus;
  }>
> {
  if (!account.membership) {
    return {
      ok: false,
      status: 403,
      code: 'WEDDING_REQUIRED',
      message: 'Complete wedding setup with a verified account to invite members.',
    };
  }

  const parsed = inviteCreateSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const weddingId = account.membership.weddingId;
  const rawToken = token();
  const expiresAt = new Date(Date.now() + inviteTtlMs);
  const db = await connectMongoDB();

  const created = await db.transaction(async (session) => {
    const bumped = await bumpTeamRev(weddingId, session);
    if (!bumped) {
      return {
        ok: false as const,
        status: 404 as const,
        code: 'NOT_FOUND',
        message: 'Wedding workspace is unavailable.',
      };
    }
    const rows = await findMembersByWedding(weddingId, session);
    const actor = rows.find((item) => item.userId === account.user.id);
    if (!actor) {
      return {
        ok: false as const,
        status: 403 as const,
        code: 'TEAM_MANAGE_FORBIDDEN',
        message: 'You no longer have access to this wedding team.',
      };
    }
    const organiserCount = rows.filter((row) => row.role === 'ORGANISER').length;
    if (!canManageTeamFor(actor.role, organiserCount)) {
      return {
        ok: false as const,
        status: 403 as const,
        code: 'TEAM_MANAGE_FORBIDDEN',
        message: 'Only Organisers can invite team members once the couple joins.',
      };
    }

    const existingEmails = await findUserEmails(rows.map((row) => row.userId));
    if (existingEmails.has(parsed.data.email)) {
      return {
        ok: false as const,
        status: 409 as const,
        code: 'ALREADY_MEMBER',
        message: 'That email address is already part of this wedding team.',
      };
    }

    const invite = await insertTeamInvite(
      {
        weddingId,
        tokenDigest: digest(rawToken),
        recipientEmail: parsed.data.email,
        invitedRole: parsed.data.role,
        expiresAt,
      },
      session,
    );
    return { ok: true as const, invite };
  });

  if (!created.ok) return created;

  const baseOrigin = (process.env.APP_ORIGIN?.trim() || origin).replace(/\/+$/, '');
  const inviteUrl = `${baseOrigin}/team/accept#token=${rawToken}`;
  const wedding = await readWedding(weddingId);
  const bride = wedding?.couple?.brideName?.trim() || '';
  const groom = wedding?.couple?.groomName?.trim() || '';
  const weddingName =
    bride && groom
      ? `${bride} & ${groom}’s Wedding`
      : bride || groom
        ? `${bride || groom}’s Wedding`
        : 'Make My Marriage';

  const emailStatus = await sendTeamInviteEmail({
    to: created.invite.recipientEmail,
    inviteId: created.invite.id,
    inviterName: account.user.fullName,
    weddingName,
    role: created.invite.invitedRole,
    inviteUrl,
    expiresAt: created.invite.expiresAt,
  });

  return {
    ok: true,
    data: {
      invite: {
        id: created.invite.id,
        recipientEmail: created.invite.recipientEmail,
        invitedRole: created.invite.invitedRole,
        expiresAt: created.invite.expiresAt.toISOString(),
      },
      inviteUrl,
      emailStatus,
    },
  };
}

export async function revokeInvite(
  account: TeamAccount,
  inviteId: string,
): Promise<TeamServiceResult<null>> {
  if (!validMemberId(inviteId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid invite identifier.' };
  }
  if (!account.membership) {
    return {
      ok: false,
      status: 403,
      code: 'WEDDING_REQUIRED',
      message: 'Complete wedding setup with a verified account to revoke invites.',
    };
  }
  const weddingId = account.membership.weddingId;
  const db = await connectMongoDB();
  return db.transaction(async (session) => {
    const bumped = await bumpTeamRev(weddingId, session);
    if (!bumped) {
      return {
        ok: false as const,
        status: 404 as const,
        code: 'NOT_FOUND',
        message: 'Wedding workspace is unavailable.',
      };
    }
    const rows = await findMembersByWedding(weddingId, session);
    const actor = rows.find((item) => item.userId === account.user.id);
    if (!actor) {
      return {
        ok: false as const,
        status: 403 as const,
        code: 'TEAM_MANAGE_FORBIDDEN',
        message: 'You no longer have access to this wedding team.',
      };
    }
    const organiserCount = rows.filter((row) => row.role === 'ORGANISER').length;
    if (!canManageTeamFor(actor.role, organiserCount)) {
      return {
        ok: false as const,
        status: 403 as const,
        code: 'TEAM_MANAGE_FORBIDDEN',
        message: 'Only Organisers can revoke invites once the couple joins.',
      };
    }
    const revoked = await revokeTeamInviteById(weddingId, inviteId, session);
    if (!revoked) {
      return {
        ok: false as const,
        status: 404 as const,
        code: 'NOT_FOUND',
        message: 'Invite not found.',
      };
    }
    return { ok: true as const, data: null };
  });
}

export async function acceptTeamInvite(
  account: TeamAccount,
  body: Record<string, unknown>,
): Promise<
  TeamServiceResult<{
    role: TeamRole;
    rotation: Awaited<ReturnType<typeof rotateForMembership>>;
  }>
> {
  if (account.localOnly) {
    return {
      ok: false,
      status: 403,
      code: 'VERIFICATION_REQUIRED',
      message: 'Use a verified account to accept a team invitation.',
    };
  }

  const parsed = acceptInviteSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const db = await connectMongoDB();
  try {
    return await db.transaction(async (session) => {
      const invite = await findActiveTeamInviteByDigest(digest(parsed.token), session);
      if (!invite) {
        return {
          ok: false as const,
          status: 404 as const,
          code: 'INVITE_INVALID',
          message: 'This invitation link is invalid, expired, or has already been used.',
        };
      }
      if (invite.recipientEmail !== account.user.email.toLowerCase()) {
        return {
          ok: false as const,
          status: 403 as const,
          code: 'EMAIL_MISMATCH',
          message: 'Sign in with the email address that received this invitation.',
        };
      }
      const existing = await membershipFor(account.user.id, session);
      if (existing) {
        return {
          ok: false as const,
          status: 409 as const,
          code: 'ALREADY_JOINED',
          message: 'This account is already linked to a wedding workspace.',
        };
      }
      const bumped = await bumpTeamRev(invite.weddingId, session);
      if (!bumped) {
        return {
          ok: false as const,
          status: 404 as const,
          code: 'NOT_FOUND',
          message: 'Wedding workspace is unavailable.',
        };
      }
      const consumed = await consumeTeamInvite(invite.id, session);
      if (!consumed) {
        return {
          ok: false as const,
          status: 409 as const,
          code: 'INVITE_USED',
          message: 'This invitation has already been used or revoked.',
        };
      }
      await insertMembership(account.user.id, invite.weddingId, invite.invitedRole, session);
      const rotation = await rotateForMembership(account, session);
      return { ok: true as const, data: { role: invite.invitedRole, rotation } };
    });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 11000) {
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_JOINED',
        message: 'This account is already linked to a wedding workspace.',
      };
    }
    throw error;
  }
}

export async function removeTeamMember(
  account: TeamAccount,
  memberId: string,
): Promise<TeamServiceResult<null>> {
  if (!validMemberId(memberId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid member identifier.' };
  }
  if (!account.membership) {
    return {
      ok: false,
      status: 403,
      code: 'WEDDING_REQUIRED',
      message: 'Complete wedding setup with a verified account to manage the team.',
    };
  }

  const weddingId = account.membership.weddingId;
  const db = await connectMongoDB();
  return db.transaction(async (session) => {
    const bumped = await bumpTeamRev(weddingId, session);
    if (!bumped) {
      return {
        ok: false as const,
        status: 404 as const,
        code: 'NOT_FOUND',
        message: 'Wedding workspace is unavailable.',
      };
    }
    const members = await findMembersByWedding(weddingId, session);
    const actor = members.find((item) => item.userId === account.user.id);
    if (!actor) {
      return {
        ok: false as const,
        status: 403 as const,
        code: 'TEAM_MANAGE_FORBIDDEN',
        message: 'You no longer have access to this wedding team.',
      };
    }
    const organiserCount = members.filter((item) => item.role === 'ORGANISER').length;
    if (!canManageTeamFor(actor.role, organiserCount)) {
      return {
        ok: false as const,
        status: 403 as const,
        code: 'TEAM_MANAGE_FORBIDDEN',
        message: 'Only Organisers can remove team members once the couple joins.',
      };
    }
    const target = members.find((item) => item.id === memberId);
    if (!target) {
      return {
        ok: false as const,
        status: 404 as const,
        code: 'NOT_FOUND',
        message: 'Team member not found.',
      };
    }
    if (members.length <= 1) {
      return {
        ok: false as const,
        status: 409 as const,
        code: 'LAST_MEMBER',
        message: 'Keep at least one member in the wedding workspace.',
      };
    }
    if (target.role === 'ORGANISER' && organiserCount <= 1) {
      return {
        ok: false as const,
        status: 409 as const,
        code: 'LAST_ORGANISER',
        message: 'Add another Organiser before removing the last Organiser.',
      };
    }
    await deleteMembershipById(weddingId, target.id, session);
    await unassignTasksForMember(weddingId, target.id, session);
    await bumpSessionVersion(target.userId, session);
    await revokeAllUserSessions(target.userId, session);
    return { ok: true as const, data: null };
  });
}
