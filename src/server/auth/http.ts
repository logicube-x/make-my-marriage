import 'server-only';
import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { cookieOptions, sessionName, sessionSeconds, startSession } from '@/server/auth/session';
import { limitAttempts } from '@/server/security/auth-limits';

type Operation = 'register' | 'login' | 'logout' | 'verify' | 'me' | 'csrf';

export async function signedInResponse(
  request: NextRequest,
  identity: Parameters<typeof startSession>[0],
) {
  const raw = await startSession(identity, request.cookies.get(sessionName)?.value);
  const response = NextResponse.json({ data: { authenticated: true } });
  response.cookies.set(sessionName, raw, { ...cookieOptions, maxAge: sessionSeconds });
  return response;
}

export function failure(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}
export function invalidInput() {
  return failure(400, 'INVALID_INPUT', 'Check the fields and try again.');
}
export function unsigned() {
  return failure(401, 'UNAUTHENTICATED', 'Sign in to continue.');
}

export async function throttle(key: string, limit: number) {
  const retry = await limitAttempts(key, limit);
  if (!retry) return null;
  const response = failure(
    429,
    'RATE_LIMITED',
    'Too many attempts. Please wait before trying again.',
  );
  response.headers.set('Retry-After', String(retry));
  return response;
}

function validOrigin(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (!origin || request.headers.get('sec-fetch-site') === 'cross-site') return false;
  if (process.env.APP_ORIGIN) return origin === process.env.APP_ORIGIN;
  return (
    process.env.NODE_ENV === 'development' &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) &&
    origin === 'http://' + request.headers.get('host')
  );
}

type Handler = (
  req: NextRequest,
  body: Record<string, unknown>,
  id: string,
) => Promise<NextResponse>;

async function dispatch(req: NextRequest, op: Operation, handler: Handler, id: string) {
  const params = req.nextUrl.searchParams;
  if (op === 'csrf' ? params.size !== 1 || params.get('scope') !== 'TEAM' : params.size !== 0)
    return invalidInput();
  if (req.method === 'GET') return handler(req, {}, id);
  if (!validOrigin(req)) return failure(403, 'ORIGIN_DENIED', 'Reload the page and try again.');
  if (!/^application\/json(?:;|$)/i.test(req.headers.get('content-type') ?? ''))
    return invalidInput();
  const reader = req.body?.getReader();
  if (!reader) return invalidInput();
  const chunks: Buffer[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 4096) {
      await reader.cancel();
      return failure(413, 'BODY_TOO_LARGE', 'Request too large.');
    }
    chunks.push(Buffer.from(value));
  }
  let body: unknown;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    return invalidInput();
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalidInput();
  if (op !== 'logout') {
    // Only trust ingress headers when the application runs behind Vercel.
    const source = process.env.VERCEL === '1' ? req.headers.get('x-vercel-forwarded-for') : null;
    const limited = await throttle('source:' + op + ':' + (source ?? 'shared'), source ? 60 : 300);
    if (limited) return limited;
  }
  return handler(req, body as Record<string, unknown>, id);
}

export function authRoute(op: Operation, handler: Handler) {
  return async function route(req: NextRequest) {
    const id = randomUUID();
    const start = Date.now();
    let response: NextResponse;
    try {
      response = await dispatch(req, op, handler, id);
    } catch {
      response = failure(
        503,
        'UNAVAILABLE',
        'The service is unavailable. Please try again shortly.',
      );
    }
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Request-Id', id);
    if (response.status !== 204) {
      const body = await response.json();
      response = NextResponse.json(
        { ...body, requestId: id },
        { status: response.status, headers: response.headers },
      );
    }
    console.info({
      requestId: id,
      route: '/api/v1/auth/' + op,
      status: response.status,
      durationMs: Date.now() - start,
    });
    return response;
  };
}
