import { NextResponse } from 'next/server';
import { publishSite } from '@/modules/site/site.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export const POST = teamRoute('/api/v1/site/publish', async ({ account, body }) => {
  const result = await publishSite(account, body);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 200 });
});
