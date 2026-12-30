import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { runPhotoCleanupJob } from '@/jobs/photo-cleanup';
import { verifyCronAuthorization } from '@/server/security/cron-auth';

export const dynamic = 'force-dynamic';

const ROUTE = '/api/internal/cron/photos';

function privateJson(body: unknown, status: number, requestId: string) {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Request-Id': requestId,
    },
  });
}

export async function GET(req: NextRequest) {
  const requestId = randomUUID();
  const startedAt = Date.now();

  const auth = verifyCronAuthorization(req.headers.get('authorization'), process.env.CRON_SECRET);
  if (!auth.ok) {
    console.info(
      JSON.stringify({
        requestId,
        route: ROUTE,
        status: auth.status,
        durationMs: Date.now() - startedAt,
      }),
    );
    return privateJson(
      { error: { code: auth.code, message: auth.message } },
      auth.status,
      requestId,
    );
  }

  try {
    const summary = await runPhotoCleanupJob();
    console.info(
      JSON.stringify({
        requestId,
        route: ROUTE,
        status: 200,
        durationMs: Date.now() - startedAt,
        ...summary,
      }),
    );
    return privateJson({ data: summary }, 200, requestId);
  } catch {
    console.error(
      JSON.stringify({
        requestId,
        route: ROUTE,
        status: 500,
        durationMs: Date.now() - startedAt,
      }),
    );
    return privateJson(
      { error: { code: 'CLEANUP_FAILED', message: 'Scheduled photo cleanup failed.' } },
      500,
      requestId,
    );
  }
}
