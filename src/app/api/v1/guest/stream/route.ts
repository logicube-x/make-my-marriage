import { NextResponse } from 'next/server';
import { getGuestStream } from '@/modules/site/site.service';
import { guestError, guestRoute } from '@/server/auth/guest-route';

export const GET = guestRoute(
  '/api/v1/guest/stream',
  async ({ guest }) => {
    const result = await getGuestStream(guest);
    if (!result.ok) return guestError(result.status, result.code, result.message);
    return NextResponse.json({ data: result.data }, { status: 200 });
  },
  { allowedKinds: ['FAMILY', 'STREAM'] },
);
