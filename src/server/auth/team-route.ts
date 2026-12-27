import 'server-only';
import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { matchesCsrf, resolveSession, sessionName, type TeamAccount } from '@/server/auth/session';
import { validOrigin } from '@/server/security/origin';

export type TeamFailure = {
  ok: false;
  status: 400 | 401 | 403 | 404 | 409 | 429;
  code: string;
  message: string;
  currentRev?: number;
  fields?: string[];
};

export function jsonError(
  status: number,
  code: string,
  message: string,
  extra?: { currentRev?: number | undefined; fields?: string[] | undefined },
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(extra?.currentRev !== undefined && { currentRev: extra.currentRev }),
        ...(extra?.fields?.length && { fields: extra.fields }),
      },
    },
    { status },
  );
}

export function fromServiceFailure(result: TeamFailure) {
  return jsonError(result.status, result.code, result.message, {
    currentRev: result.currentRev,
    fields: result.fields,
  });
}

async function parseJsonBody(req: NextRequest, maxBytes = 16384) {
  if (!/^application\/json(?:;|$)/i.test(req.headers.get('content-type') ?? '')) {
    return {
      ok: false as const,
      response: jsonError(400, 'INVALID_INPUT', 'Send a JSON request body.'),
    };
  }
  const reader = req.body?.getReader();
  if (!reader) {
    return {
      ok: false as const,
      response: jsonError(400, 'INVALID_INPUT', 'Check the fields and try again.'),
    };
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
        response: jsonError(413, 'BODY_TOO_LARGE', 'Request too large.'),
      };
    }
    chunks.push(Buffer.from(value));
  }
  let body: unknown;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    return {
      ok: false as const,
      response: jsonError(400, 'INVALID_INPUT', 'Check the fields and try again.'),
    };
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false as const,
      response: jsonError(400, 'INVALID_INPUT', 'Check the fields and try again.'),
    };
  }
  return { ok: true as const, body: body as Record<string, unknown> };
}

type RouteHandler = (context: {
  account: TeamAccount;
  body: Record<string, unknown>;
  req: NextRequest;
  requestId: string;
}) => Promise<NextResponse>;

export function teamRoute(routeTemplate: string, handler: RouteHandler, maxBytes = 16384) {
  return async function handle(req: NextRequest) {
    const requestId = randomUUID();
    const start = Date.now();
    let response: NextResponse;

    try {
      const isWrite = req.method !== 'GET';
      if (isWrite && !validOrigin(req.headers)) {
        response = jsonError(403, 'ORIGIN_DENIED', 'Reload the page and try again.');
      } else {
        const raw = req.cookies.get(sessionName)?.value;
        const account = await resolveSession(raw);
        if (!account || !raw) {
          response = jsonError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
        } else if (isWrite && !matchesCsrf(raw, req.headers.get('x-csrf-token'))) {
          response = jsonError(403, 'CSRF_DENIED', 'Reload the page and try again.');
        } else {
          let body: Record<string, unknown> = {};
          const needsJsonBody =
            isWrite &&
            !(
              req.method === 'DELETE' &&
              !req.headers.get('content-type') &&
              (req.headers.get('content-length') === '0' || !req.headers.get('content-length'))
            );
          if (needsJsonBody) {
            const parsed = await parseJsonBody(req, maxBytes);
            if (!parsed.ok) {
              response = parsed.response;
            } else {
              body = parsed.body;
              response = await handler({ account, body, req, requestId });
            }
          } else {
            response = await handler({ account, body, req, requestId });
          }
        }
      }
    } catch {
      response = jsonError(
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
