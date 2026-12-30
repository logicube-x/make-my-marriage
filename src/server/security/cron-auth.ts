import { createHash, timingSafeEqual } from 'node:crypto';

export type CronAuthResult =
  { ok: true } | { ok: false; status: 401 | 503; code: string; message: string };

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

/**
 * Authenticate scheduled cron requests separately from browser sessions.
 * Fails closed when CRON_SECRET is missing or too short.
 */
export function verifyCronAuthorization(
  authorizationHeader: string | null | undefined,
  configuredSecret: string | undefined,
): CronAuthResult {
  const secret = configuredSecret?.trim();
  if (!secret || secret.length < 16) {
    return {
      ok: false,
      status: 503,
      code: 'CRON_NOT_CONFIGURED',
      message: 'Scheduled cleanup is not configured.',
    };
  }

  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Valid cron authorisation is required.',
    };
  }

  const presented = authorizationHeader.slice('Bearer '.length).trim();
  if (!presented || !timingSafeEqual(sha256(presented), sha256(secret))) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Valid cron authorisation is required.',
    };
  }

  return { ok: true };
}
