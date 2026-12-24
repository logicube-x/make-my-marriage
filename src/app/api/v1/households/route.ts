import { NextResponse } from 'next/server';
import { createHousehold, listHouseholds } from '@/modules/households/household.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export const GET = teamRoute('/api/v1/households', async ({ account, req }) => {
  const result = await listHouseholds(account, req.nextUrl.searchParams);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 200 });
});

export const POST = teamRoute('/api/v1/households', async ({ account, body }) => {
  const result = await createHousehold(account, body);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 201 });
});
