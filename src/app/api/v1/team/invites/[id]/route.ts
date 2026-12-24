import { NextResponse, type NextRequest } from 'next/server';
import { revokeInvite } from '@/modules/members/member.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

type RouteContext = { params: Promise<{ id: string }> };

export function DELETE(req: NextRequest, context: RouteContext) {
  return teamRoute('/api/v1/team/invites/[id]', async ({ account }) => {
    const { id } = await context.params;
    const result = await revokeInvite(account, id);
    if (!result.ok) return fromServiceFailure(result);
    return new NextResponse(null, { status: 204 });
  })(req);
}
