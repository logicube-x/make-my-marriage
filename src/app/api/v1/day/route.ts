import { NextResponse } from 'next/server';
import { getDaySchedule } from '@/modules/day/day.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export const GET = teamRoute('/api/v1/day', async ({ account, req }) => {
  const result = await getDaySchedule(account, req.nextUrl.searchParams);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 200 });
});
