import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { cookieOptions } from '@/server/auth/session';
import {
  createGoogleAuthUrl,
  googleCallbackUrl,
  googleOAuthCookieName,
  googleOAuthMaxAgeSeconds,
  serializeGoogleOAuthCookie,
} from '@/server/integrations/google/auth';

export async function GET(req: NextRequest) {
  const requestId = randomUUID();
  const baseOrigin = (process.env.APP_ORIGIN?.trim() || req.nextUrl.origin).replace(/\/+$/, '');
  const redirectUri = googleCallbackUrl(req.nextUrl.origin);

  const auth = redirectUri ? createGoogleAuthUrl(redirectUri) : null;
  if (!auth) {
    const response = NextResponse.redirect(new URL('/login?google=unavailable', baseOrigin));
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Request-Id', requestId);
    return response;
  }

  const response = NextResponse.redirect(auth.authUrl);
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('X-Request-Id', requestId);
  response.cookies.set(googleOAuthCookieName, serializeGoogleOAuthCookie(auth.cookiePayload), {
    ...cookieOptions,
    maxAge: googleOAuthMaxAgeSeconds,
  });
  return response;
}
