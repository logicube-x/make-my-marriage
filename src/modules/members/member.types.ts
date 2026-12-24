export const teamRoles = ['ORGANISER', 'ADMIN'] as const;
export type TeamRole = (typeof teamRoles)[number];

export type TeamMemberItem = {
  id: string;
  fullName: string;
  role: TeamRole;
  isSelf: boolean;
};

export type TeamInviteItem = {
  id: string;
  recipientEmail: string;
  invitedRole: TeamRole;
  expiresAt: string;
};

export type TeamListData = {
  members: TeamMemberItem[];
  invites: TeamInviteItem[];
  canManageTeam: boolean;
  organiserCount: number;
  currentRole: TeamRole;
};

export type InviteCreateInput = {
  email: string;
  role: TeamRole;
};

export type TeamFailure = {
  ok: false;
  status: 400 | 401 | 403 | 404 | 409;
  code: string;
  message: string;
  fields?: string[];
};

export type TeamServiceResult<T> = { ok: true; data: T } | TeamFailure;
