import { NextResponse } from 'next/server';

import { authRoute, failure, invalidInput, unsigned } from '@/server/auth/http';
import {
  cookieOptions,
  matchesCsrf,
  resolveSession,
  revoke,
  sessionName,
} from '@/server/auth/session';

export const POST = authRoute('logout', async (req, body) => {
  if (Object.keys(body).length) return invalidInput();
  const raw = req.cookies.get(sessionName)?.value;
  if (!raw || !(await resolveSession(raw))) return unsigned();
  if (!matchesCsrf(raw, req.headers.get('X-CSRF-Token')))
    return failure(403, 'CSRF_DENIED', 'Please try signing out again.');
  await revoke(raw);
  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(sessionName, '', { ...cookieOptions, maxAge: 0 });
  return response;
});
