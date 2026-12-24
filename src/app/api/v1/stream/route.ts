import { NextResponse } from 'next/server';
import { getStream, saveStream } from '@/modules/site/site.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export const GET = teamRoute('/api/v1/stream', async ({ account }) => {
  const result = await getStream(account);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 200 });
});

export const PUT = teamRoute('/api/v1/stream', async ({ account, body }) => {
  const result = await saveStream(account, body);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 200 });
});
