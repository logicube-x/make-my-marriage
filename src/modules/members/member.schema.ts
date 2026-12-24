import { teamRoles, type InviteCreateInput, type TeamRole } from '@/modules/members/member.types';

const objectIdPattern = /^[a-f0-9]{24}$/;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const emailPattern = /^[^\s@,<>.]+(?:\.[^\s@,<>.]+)*@[^\s@,<>.]+(?:\.[^\s@,<>.]+)+$/;

export function validMemberId(value: unknown): value is string {
  return typeof value === 'string' && objectIdPattern.test(value);
}

export function inviteCreateSchema(
  body: Record<string, unknown>,
): { ok: true; data: InviteCreateInput } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => key !== 'email' && key !== 'role');
  if (unknown.length) {
    return { ok: false, message: 'Remove unsupported fields before inviting.', fields: unknown };
  }

  if (
    typeof body.email !== 'string' ||
    body.email.trim().length > 254 ||
    !emailPattern.test(body.email.trim())
  ) {
    return { ok: false, message: 'Enter a valid email address.', fields: ['email'] };
  }

  if (typeof body.role !== 'string' || !teamRoles.includes(body.role as TeamRole)) {
    return { ok: false, message: 'Choose Organiser or Admin.', fields: ['role'] };
  }

  return {
    ok: true,
    data: {
      email: body.email.trim().toLowerCase(),
      role: body.role as TeamRole,
    },
  };
}

export function acceptInviteSchema(
  body: Record<string, unknown>,
): { ok: true; token: string } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => key !== 'token');
  if (unknown.length) {
    return { ok: false, message: 'Remove unsupported fields before accepting.', fields: unknown };
  }
  if (typeof body.token !== 'string' || !tokenPattern.test(body.token)) {
    return { ok: false, message: 'This invitation link is invalid.', fields: ['token'] };
  }
  return { ok: true, token: body.token };
}
