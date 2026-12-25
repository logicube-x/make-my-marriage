import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { exchangeGuestLink } from '@/modules/households/household.service';
import { guestError, parseGuestJson } from '@/server/auth/guest-route';
import { guestCookieOptions, guestSessionName } from '@/server/auth/guest-session';
import { validOrigin } from '@/server/security/origin';

export async function POST(req: NextRequest) {
  const requestId = randomUUID();
  const start = Date.now();
  let response: NextResponse;

  try {
    if (!validOrigin(req.headers)) {
      response = guestError(403, 'ORIGIN_DENIED', 'Reload the invitation and try again.');
    } else {
      const parsed = await parseGuestJson(req);
      if (!parsed.ok) {
        response = parsed.response;
      } else {
        const forwarded =
          process.env.VERCEL === '1'
            ? req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
            : undefined;
        const source = forwarded || 'shared';
        const previousGuestToken = req.cookies.get(guestSessionName)?.value;
        const result = await exchangeGuestLink(parsed.body, source, previousGuestToken);
        if (!result.ok) {
          response = guestError(result.status, result.code, result.message);
        } else {
          response = NextResponse.json(
            { data: { authenticated: true, kind: result.data.kind } },
            { status: 200 },
          );
          response.cookies.set(guestSessionName, result.data.session.value, {
            ...guestCookieOptions,
            expires: result.data.session.expiresAt,
          });
        }
      }
    }
  } catch {
    response = guestError(
      503,
      'UNAVAILABLE',
      'The service is unavailable. Please try again shortly.',
    );
  }

  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('X-Request-Id', requestId);
  const payload = (await response.json()) as Record<string, unknown>;
  const finalResponse = NextResponse.json(
    { ...payload, requestId },
    { status: response.status, headers: response.headers },
  );
  console.info({
    requestId,
    route: '/api/v1/guest/exchange',
    method: 'POST',
    status: finalResponse.status,
    durationMs: Date.now() - start,
  });
  return finalResponse;
}
