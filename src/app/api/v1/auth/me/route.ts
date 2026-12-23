import { NextResponse } from 'next/server';

import { authRoute, unsigned } from '@/server/auth/http';
import { resolveSession, sessionName } from '@/server/auth/session';

export const GET = authRoute('me', async (req) => {
  const data = await resolveSession(req.cookies.get(sessionName)?.value);
  return data
    ? NextResponse.json({ data: { user: data.user, membership: data.membership } })
    : unsigned();
});
