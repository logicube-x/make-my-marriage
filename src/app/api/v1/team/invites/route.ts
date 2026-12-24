import { NextResponse } from 'next/server';
import { inviteTeamMember } from '@/modules/members/member.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export const POST = teamRoute('/api/v1/team/invites', async ({ account, body, req }) => {
  const result = await inviteTeamMember(account, body, req.nextUrl.origin);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 201 });
});
