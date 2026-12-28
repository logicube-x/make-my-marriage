import { NextResponse } from 'next/server';

import { resetPasswordSchema } from '@/modules/auth/auth.schema';
import { resetPassword } from '@/modules/auth/auth.service';
import { authRoute, failure, invalidInput, throttle } from '@/server/auth/http';
import { cookieOptions, revokeAllUserSessions, sessionName } from '@/server/auth/session';
import { digest } from '@/server/security/credentials';

export const POST = authRoute('reset-password', async (_req, body) => {
  const fields = resetPasswordSchema(body);
  if (!fields) return invalidInput();
  const limited = await throttle('reset-password:' + digest(fields.token), 8);
  if (limited) return limited;
  const updated = await resetPassword(fields.token, fields.password, revokeAllUserSessions);
  if (!updated) {
    return failure(
      400,
      'INVALID_RESET_TOKEN',
      'This reset link is invalid or has expired. Request a new one.',
    );
  }
  const response = NextResponse.json({ data: { reset: true } }, { status: 200 });
  response.cookies.set(sessionName, '', { ...cookieOptions, maxAge: 0 });
  return response;
});
