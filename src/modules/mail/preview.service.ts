import 'server-only';
import { invitationSender } from '@/modules/mail/sender';
import { validHouseholdId } from '@/modules/households/household.schema';
import { listHouseholds } from '@/modules/households/household.service';
import { buildPreview } from '@/modules/mail/preview';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import type { TeamAccount } from '@/server/auth/session';
import type { TeamFailure } from '@/server/auth/team-route';
import type { InvitationPreview } from '@/modules/mail/preview.types';

function ids(value: unknown): string[] | null {
  return Array.isArray(value) && value.length > 0 && value.every(validHouseholdId) ? value : null;
}

export async function previewInvitations(
  account: TeamAccount,
  body: Record<string, unknown>,
): Promise<TeamFailure | { ok: true; data: InvitationPreview }> {
  const requested = ids(body.householdIds);
  const eventIds = ids(body.eventIds);
  if (
    body.purpose !== 'INVITATION' ||
    !requested ||
    ('eventIds' in body && !eventIds) ||
    Object.keys(body).some((key) => !['householdIds', 'purpose', 'eventIds'].includes(key))
  ) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'Check the selected families and functions.',
    };
  }
  const [result, meta] = await Promise.all([listHouseholds(account), readWorkspaceMeta(account)]);
  if (!result.ok) return result;
  const preview = buildPreview(result.data, meta, requested, eventIds);
  if (preview.ok) preview.data.provider = invitationSender(account)?.provider ?? null;
  return preview;
}
