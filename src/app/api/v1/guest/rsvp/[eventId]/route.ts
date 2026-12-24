import { NextResponse, type NextRequest } from 'next/server';
import { submitGuestRsvp } from '@/modules/households/household.service';
import { guestError, guestRoute } from '@/server/auth/guest-route';

type RouteContext = { params: Promise<{ eventId: string }> };

export function PUT(req: NextRequest, context: RouteContext) {
  return guestRoute('/api/v1/guest/rsvp/[eventId]', async ({ guest, body }) => {
    const { eventId } = await context.params;
    const result = await submitGuestRsvp(guest, eventId, body);
    if (!result.ok) {
      return guestError(result.status, result.code, result.message, {
        currentRev: result.currentRev,
        currentAnswer: result.currentAnswer,
      });
    }
    return NextResponse.json({ data: result.data }, { status: 200 });
  })(req);
}
