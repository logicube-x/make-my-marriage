import { NextResponse } from 'next/server';
import { acceptTeamInvite } from '@/modules/members/member.service';
import { cookieOptions, sessionName } from '@/server/auth/session';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export const POST = teamRoute('/api/v1/team/accept', async ({ account, body }) => {
  const result = await acceptTeamInvite(account, body);
  if (!result.ok) return fromServiceFailure(result);
  const response = NextResponse.json(
    { data: { joined: true, role: result.data.role } },
    { status: 201 },
  );
  response.cookies.set(sessionName, result.data.rotation.value, {
    ...cookieOptions,
    expires: result.data.rotation.expires,
  });
  return response;
});
