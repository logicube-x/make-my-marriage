import { NextResponse, type NextRequest } from 'next/server';
import { removeTeamMember } from '@/modules/members/member.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

type RouteContext = { params: Promise<{ id: string }> };

export function DELETE(req: NextRequest, context: RouteContext) {
  return teamRoute('/api/v1/members/[id]', async ({ account }) => {
    const { id } = await context.params;
    const result = await removeTeamMember(account, id);
    if (!result.ok) return fromServiceFailure(result);
    return new NextResponse(null, { status: 204 });
  })(req);
}
