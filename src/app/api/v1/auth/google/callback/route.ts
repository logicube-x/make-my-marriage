import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { signInWithGoogle } from '@/modules/auth/auth.service';
import { cookieOptions, sessionName, sessionSeconds, startSession } from '@/server/auth/session';
import {
  exchangeGoogleCode,
  googleCallbackUrl,
  googleOAuthCookieName,
  parseGoogleOAuthCookie,
  safeEqualStrings,
} from '@/server/integrations/google/auth';

function redirectWithCleanup(baseOrigin: string, path: string, requestId: string) {
  const response = NextResponse.redirect(new URL(path, baseOrigin));
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('X-Request-Id', requestId);
  response.cookies.set(googleOAuthCookieName, '', { ...cookieOptions, maxAge: 0 });
  return response;
}

export async function GET(req: NextRequest) {
  const requestId = randomUUID();
  const baseOrigin = (process.env.APP_ORIGIN?.trim() || req.nextUrl.origin).replace(/\/+$/, '');
  const start = Date.now();
  let outcomeStatus = 302;

  try {
    const oauthError = req.nextUrl.searchParams.get('error');
    if (oauthError) {
      return redirectWithCleanup(
        baseOrigin,
        oauthError === 'access_denied' ? '/login?google=cancelled' : '/login?google=error',
        requestId,
      );
    }

    const code = req.nextUrl.searchParams.get('code');
    const state = req.nextUrl.searchParams.get('state');
    const cookiePayload = parseGoogleOAuthCookie(req.cookies.get(googleOAuthCookieName)?.value);
    const redirectUri = googleCallbackUrl(req.nextUrl.origin);

    if (
      !code ||
      !state ||
      !cookiePayload ||
      !redirectUri ||
      !safeEqualStrings(state, cookiePayload.state)
    ) {
      return redirectWithCleanup(baseOrigin, '/login?google=error', requestId);
    }

    const profile = await exchangeGoogleCode({
      code,
      redirectUri,
      codeVerifier: cookiePayload.codeVerifier,
      expectedNonce: cookiePayload.nonce,
    });
    if (!profile) {
      return redirectWithCleanup(baseOrigin, '/login?google=error', requestId);
    }

    const result = await signInWithGoogle(profile);
    if (result.status !== 'signed-in') {
      return redirectWithCleanup(baseOrigin, '/login?google=conflict', requestId);
    }

    const rawSession = await startSession(
      {
        userId: result.userId,
        sessionVersion: result.sessionVersion,
        localOnly: false,
      },
      req.cookies.get(sessionName)?.value,
    );

    const response = redirectWithCleanup(baseOrigin, '/account', requestId);
    response.cookies.set(sessionName, rawSession, { ...cookieOptions, maxAge: sessionSeconds });
    return response;
  } catch {
    outcomeStatus = 302;
    return redirectWithCleanup(baseOrigin, '/login?google=error', requestId);
  } finally {
    console.info(
      JSON.stringify({
        requestId,
        route: '/api/v1/auth/google/callback',
        status: outcomeStatus,
        durationMs: Date.now() - start,
      }),
    );
  }
}
