'use server';

import { cookies, headers } from 'next/headers';
import { saveSetup } from '@/modules/onboarding/onboarding.service';
import type { SaveResult } from '@/modules/onboarding/onboarding.types';
import { cookieOptions, matchesCsrf, resolveSession, sessionName } from '@/server/auth/session';
import { validOrigin } from '@/server/security/origin';

export async function saveOnboarding(
  csrf: string,
  input: unknown,
  rev: unknown,
): Promise<SaveResult> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(sessionName)?.value;
    if (
      !raw ||
      typeof csrf !== 'string' ||
      !matchesCsrf(raw, csrf) ||
      !validOrigin(await headers())
    ) {
      return { error: 'Your session changed. Reload this page before saving.' };
    }
    const account = await resolveSession(raw);
    if (!account) return { error: 'Your session expired. Sign in again to continue.' };
    const result = await saveSetup(account, input, rev);
    if ('error' in result) return { error: result.error };
    if (result.rotation) {
      const { value, expires } = result.rotation;
      cookieStore.set(sessionName, value, { ...cookieOptions, expires });
    }
    return { saved: result.saved };
  } catch {
    return { error: 'Could not confirm the save. Your entries are still here. Please try again.' };
  }
}
