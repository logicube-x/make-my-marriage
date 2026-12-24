import { NextResponse, type NextRequest } from 'next/server';
import { replaceHouseholdLink } from '@/modules/households/household.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

type RouteContext = { params: Promise<{ id: string }> };

export function POST(req: NextRequest, context: RouteContext) {
  return teamRoute('/api/v1/households/[id]/replace-link', async ({ account, req: request }) => {
    const { id } = await context.params;
    const result = await replaceHouseholdLink(account, id, request.nextUrl.origin);
    if (!result.ok) return fromServiceFailure(result);
    return NextResponse.json({ data: result.data }, { status: 201 });
  })(req);
}
