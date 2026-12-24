import { NextResponse } from 'next/server';
import { createEvent, listEvents } from '@/modules/events/event.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export const GET = teamRoute('/api/v1/events', async ({ account }) => {
  const result = await listEvents(account);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 200 });
});

export const POST = teamRoute('/api/v1/events', async ({ account, body }) => {
  const result = await createEvent(account, body);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 201 });
});

export function HEAD() {
  return new NextResponse(null, { status: 405 });
}

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: { Allow: 'GET, POST' },
  });
}
