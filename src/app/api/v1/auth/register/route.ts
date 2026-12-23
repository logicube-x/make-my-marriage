import { NextResponse } from 'next/server';

import { credentialsSchema } from '@/modules/auth/auth.schema';
import { register, verificationSeconds } from '@/modules/auth/auth.service';
import { authRoute, failure, invalidInput, signedInResponse, throttle } from '@/server/auth/http';
import { challengeName, cookieOptions } from '@/server/auth/session';

export const POST = authRoute('register', async (req, body, id) => {
  const fields = credentialsSchema(body, true);
  if (!fields) return invalidInput();
  const { email, password, fullName } = fields;
  const limited = await throttle('register:' + email, 5);
  if (limited) return limited;
  const result = await register(email, fullName, password, id);
  if (result.status === 'signed-in') return signedInResponse(req, result);
  if (result.status === 'duplicate')
    return failure(409, 'ACCOUNT_EXISTS', 'Sign in with your original password.');
  const { challenge, delivery } = result;
  const response = NextResponse.json({ data: { delivery } }, { status: 202 });
  response.cookies.set(challengeName, challenge, { ...cookieOptions, maxAge: verificationSeconds });
  return response;
});
