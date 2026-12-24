import { NextResponse } from 'next/server';
import { guestRoute } from '@/server/auth/guest-route';
import {
  guestCookieOptions,
  guestSessionName,
  revokeGuestSession,
} from '@/server/auth/guest-session';

export const POST = guestRoute(
  '/api/v1/guest/logout',
  async ({ raw }) => {
    await revokeGuestSession(raw);
    const response = new NextResponse(null, { status: 204 });
    response.cookies.set(guestSessionName, '', { ...guestCookieOptions, maxAge: 0 });
    return response;
  },
  { requireCsrf: false, allowedKinds: ['FAMILY', 'STREAM'] },
);
