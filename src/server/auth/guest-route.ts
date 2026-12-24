import 'server-only';
import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import {
  guestSessionName,
  matchesGuestCsrf,
  resolveGuestSession,
  type GuestContext,
  type GuestKind,
} from '@/server/auth/guest-session';
import { validOrigin } from '@/server/security/origin';

export function guestError(
  status: number,
  code: string,
  message: string,
  extra?: { currentRev?: number | undefined; currentAnswer?: string | undefined },
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(extra?.currentRev !== undefined && { currentRev: extra.currentRev }),
        ...(extra?.currentAnswer !== undefined && { currentAnswer: extra.currentAnswer }),
      },
    },
    { status },
  );
}

export async function parseGuestJson(req: NextRequest, maxBytes = 4096) {
  if (!/^application\/json(?:;|$)/i.test(req.headers.get('content-type') ?? '')) {
    return { ok: false as const, response: guestError(400, 'INVALID_INPUT', 'Send a JSON body.') };
  }
  const reader = req.body?.getReader();
  if (!reader) {
    return { ok: false as const, response: guestError(400, 'INVALID_INPUT', 'Invalid request.') };
  }
  const chunks: Buffer[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      return {
        ok: false as const,
        response: guestError(413, 'BODY_TOO_LARGE', 'Request too large.'),
      };
    }
    chunks.push(Buffer.from(value));
  }
  let body: unknown;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    return { ok: false as const, response: guestError(400, 'INVALID_INPUT', 'Invalid JSON.') };
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false as const, response: guestError(400, 'INVALID_INPUT', 'Invalid JSON.') };
  }
  return { ok: true as const, body: body as Record<string, unknown> };
}

export function guestRoute(
  routeTemplate: string,
  handler: (context: {
    guest: GuestContext;
    body: Record<string, unknown>;
    raw: string;
  }) => Promise<NextResponse>,
  {
    requireCsrf = true,
    allowedKinds = ['FAMILY'],
  }: { requireCsrf?: boolean; allowedKinds?: readonly GuestKind[] } = {},
) {
  return async function handle(req: NextRequest) {
    const requestId = randomUUID();
    const start = Date.now();
    let response: NextResponse;

    try {
      const isWrite = req.method !== 'GET';
      if (isWrite && !validOrigin(req.headers)) {
        response = guestError(403, 'ORIGIN_DENIED', 'Reload the invitation and try again.');
      } else {
        const raw = req.cookies.get(guestSessionName)?.value;
        const guest = await resolveGuestSession(raw);
        if (!guest || !raw) {
          response = guestError(
            401,
            'UNAUTHENTICATED',
            'Your invitation link expired or was replaced. Open the latest link sent to you.',
          );
        } else if (!allowedKinds.includes(guest.kind)) {
          response = guestError(
            403,
            'FORBIDDEN',
            'This link does not have permission to view this page.',
          );
        } else if (
          isWrite &&
          requireCsrf &&
          !matchesGuestCsrf(raw, req.headers.get('x-csrf-token'))
        ) {
          response = guestError(403, 'CSRF_DENIED', 'Reload the invitation and try again.');
        } else if (isWrite && requireCsrf) {
          const parsed = await parseGuestJson(req);
          response = parsed.ok ? await handler({ guest, body: parsed.body, raw }) : parsed.response;
        } else {
          response = await handler({ guest, body: {}, raw });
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
    if (response.status !== 204) {
      const payload = (await response.json()) as Record<string, unknown>;
      response = NextResponse.json(
        { ...payload, requestId },
        { status: response.status, headers: response.headers },
      );
    }
    console.info({
      requestId,
      route: routeTemplate,
      method: req.method,
      status: response.status,
      durationMs: Date.now() - start,
    });
    return response;
  };
}
