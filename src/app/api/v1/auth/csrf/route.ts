import { NextResponse } from 'next/server';

import { guestCsrfToken, guestSessionName, resolveGuestSession } from '@/server/auth/guest-session';
import { authRoute, unsigned } from '@/server/auth/http';
import { csrfToken, resolveSession, sessionName } from '@/server/auth/session';

export const GET = authRoute('csrf', async (req) => {
  const scope = req.nextUrl.searchParams.get('scope');
  if (scope === 'GUEST') {
    const raw = req.cookies.get(guestSessionName)?.value;
    if (!raw || !(await resolveGuestSession(raw))) return unsigned();
    return NextResponse.json({ data: { token: guestCsrfToken(raw) } });
  }
  const raw = req.cookies.get(sessionName)?.value;
  if (!raw || !(await resolveSession(raw))) return unsigned();
  return NextResponse.json({ data: { token: csrfToken(raw) } });
});
