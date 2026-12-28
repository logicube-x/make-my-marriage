import { NextResponse } from 'next/server';

import { forgotPasswordSchema } from '@/modules/auth/auth.schema';
import { requestPasswordReset } from '@/modules/auth/auth.service';
import { authRoute, invalidInput, throttle } from '@/server/auth/http';

export const POST = authRoute('forgot-password', async (req, body, id) => {
  const fields = forgotPasswordSchema(body);
  if (!fields) return invalidInput();
  const limited = await throttle('forgot-password:' + fields.email, 5);
  if (limited) return limited;
  const result = await requestPasswordReset(fields.email, req.nextUrl.origin, id);
  return NextResponse.json(
    {
      data: {
        delivery: result.delivery,
        message: 'If an account exists for that email, a reset link has been sent.',
      },
    },
    { status: 202 },
  );
});
