import { NextResponse } from 'next/server';

import { verificationSchema } from '@/modules/auth/auth.schema';
import { verify } from '@/modules/auth/auth.service';
import { authRoute, failure, throttle } from '@/server/auth/http';
import { challengeName, cookieOptions } from '@/server/auth/session';

export const POST = authRoute('verify', async (req, body) => {
  const challenge = req.cookies.get(challengeName)?.value;
  const code = verificationSchema(body);
  const invalid = () => failure(400, 'INVALID_CODE', 'Check the code or request a new one.');
  if (!challenge || !/^[A-Za-z0-9_-]{43}$/.test(challenge) || !code) return invalid();
  const limited = await throttle('verify:' + challenge, 8);
  if (limited) return limited;
  if (!(await verify(challenge, code))) return invalid();
  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(challengeName, '', { ...cookieOptions, maxAge: 0 });
  return response;
});
