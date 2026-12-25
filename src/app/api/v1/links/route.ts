import { NextResponse } from 'next/server';
import { createStreamLink, listStreamLinks } from '@/modules/site/site.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export const GET = teamRoute('/api/v1/links', async ({ account }) => {
  const result = await listStreamLinks(account);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 200 });
});

export const POST = teamRoute('/api/v1/links', async ({ account, body, req }) => {
  const origin = (process.env.APP_ORIGIN?.trim() || req.nextUrl.origin).replace(/\/+$/, '');
  const result = await createStreamLink(account, body, origin);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 201 });
});
