import { NextResponse, type NextRequest } from 'next/server';
import {
  getHousehold,
  removeHousehold,
  updateHousehold,
} from '@/modules/households/household.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

type RouteContext = { params: Promise<{ id: string }> };

export function GET(req: NextRequest, context: RouteContext) {
  return teamRoute('/api/v1/households/[id]', async ({ account }) => {
    const { id } = await context.params;
    const result = await getHousehold(account, id);
    if (!result.ok) return fromServiceFailure(result);
    return NextResponse.json({ data: result.data }, { status: 200 });
  })(req);
}

export function PATCH(req: NextRequest, context: RouteContext) {
  return teamRoute('/api/v1/households/[id]', async ({ account, body }) => {
    const { id } = await context.params;
    const result = await updateHousehold(account, id, body);
    if (!result.ok) return fromServiceFailure(result);
    return NextResponse.json({ data: result.data }, { status: 200 });
  })(req);
}

export function DELETE(req: NextRequest, context: RouteContext) {
  return teamRoute('/api/v1/households/[id]', async ({ account }) => {
    const { id } = await context.params;
    const result = await removeHousehold(account, id);
    if (!result.ok) return fromServiceFailure(result);
    return new NextResponse(null, { status: 204 });
  })(req);
}
