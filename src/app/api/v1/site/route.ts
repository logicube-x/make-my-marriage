import { NextResponse } from 'next/server';
import { getSite, saveSiteDraft } from '@/modules/site/site.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export const GET = teamRoute('/api/v1/site', async ({ account }) => {
  const result = await getSite(account);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 200 });
});

export const PUT = teamRoute('/api/v1/site', async ({ account, body }) => {
  const result = await saveSiteDraft(account, body);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 200 });
});
