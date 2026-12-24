import { NextResponse, type NextRequest } from 'next/server';
import { updateDayEvent } from '@/modules/day/day.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

type RouteContext = { params: Promise<{ id: string }> };

export function PATCH(req: NextRequest, context: RouteContext) {
  return teamRoute('/api/v1/day/events/[id]', async ({ account, body }) => {
    const { id } = await context.params;
    const result = await updateDayEvent(account, id, body);
    if (!result.ok) return fromServiceFailure(result);
    return NextResponse.json({ data: result.data }, { status: 200 });
  })(req);
}
