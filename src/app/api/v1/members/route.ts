import { NextResponse } from 'next/server';
import { listTeam } from '@/modules/members/member.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export const GET = teamRoute('/api/v1/members', async ({ account }) => {
  const result = await listTeam(account);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 200 });
});
