import { NextResponse } from 'next/server';

import { authRoute, unsigned } from '@/server/auth/http';
import { csrfToken, resolveSession, sessionName } from '@/server/auth/session';

export const GET = authRoute('csrf', async (req) => {
  const raw = req.cookies.get(sessionName)?.value;
  if (!raw || !(await resolveSession(raw))) return unsigned();
  return NextResponse.json({ data: { token: csrfToken(raw) } });
});
