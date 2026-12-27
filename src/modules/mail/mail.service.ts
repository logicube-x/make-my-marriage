import 'server-only';
import { randomUUID } from 'node:crypto';
import { validHouseholdId } from '@/modules/households/household.schema';
import { issueEmailLink } from '@/modules/households/household.service';
import { invitationEmail } from '@/modules/mail/email';
import {
  claimBatch,
  findBatch,
  hasUnresolvedSend,
  finishBatch,
  queueBatch,
  recordAttempt,
  weddingBatches,
} from '@/modules/mail/mail.repository';
import { previewInvitations } from '@/modules/mail/preview.service';
import type { Delivery } from '@/modules/mail/preview.types';
import type { TeamAccount } from '@/server/auth/session';
import type { TeamFailure } from '@/server/auth/team-route';
import { invitationSender } from '@/modules/mail/sender';
import { gmailAccess, submitGmail } from '@/server/integrations/google/invitation';
import { submitInvitation } from '@/server/integrations/resend/invitation';

type Saved = NonNullable<Awaited<ReturnType<typeof findBatch>>>;
const invalid: TeamFailure = {
  ok: false,
  status: 400,
  code: 'INVALID_INPUT',
  message: 'Select one family to send an invitation.',
};
const stale: TeamFailure = {
  ok: false,
  status: 409,
  code: 'PREVIEW_CHANGED',
  message: 'Details changed. Go back and review a fresh invitation.',
};
const missing: TeamFailure = {
  ok: false,
  status: 404,
  code: 'NOT_FOUND',
  message: 'Invitation unavailable.',
};
const unavailable: TeamFailure = {
  ok: false,
  status: 409,
  code: 'MAIL_UNAVAILABLE',
  message: 'Check the email sender configuration before sending.',
};

function delivery(batch: Saved): Delivery {
  const row = batch.recipients[0]!;
  const expired =
    row.status === 'Sending' && batch.leaseUntil && batch.leaseUntil.getTime() <= Date.now();
  return {
    provider: batch.provider,
    status: expired ? 'Needs review' : row.status,
    campaignId: batch.campaignId.toString(),
    ...(row.sentAt && { sentAt: row.sentAt.toISOString() }),
  };
}
function progress(batch: Saved | null) {
  if (!batch) return missing;
  const data = delivery(batch);
  return {
    ok: true as const,
    data: {
      ...data,
      total: 1,
      sent: Number(data.status === 'Sent'),
      pending: Number(data.status === 'Pending'),
      processing: Number(data.status === 'Sending'),
      failed: Number(data.status === 'Failed'),
      skipped: Number(data.status === 'Skipped'),
      needsReview: data.status === 'Needs review',
      nextSequence: data.status === 'Pending' ? 1 : null,
    },
  };
}
export async function invitationHistory(account: TeamAccount) {
  const history: Record<string, Delivery> = {};
  if (account.membership) {
    for (const batch of await weddingBatches(account.membership.weddingId)) {
      const id = batch.recipients[0]!.householdId.toString();
      const item = delivery(batch);
      const latest = (history[id] ??= item);
      if (item.sentAt && !latest.sentAt) latest.sentAt = item.sentAt;
    }
  }
  return history;
}

export async function confirmInvitation(account: TeamAccount, body: Record<string, unknown>) {
  const weddingId = account.membership?.weddingId;
  if (!weddingId) return missing;
  const { campaignId, ...selection } = body;
  const { householdIds, eventIds, purpose } = selection;
  if (
    !validHouseholdId(campaignId) ||
    purpose !== 'INVITATION' ||
    !Array.isArray(householdIds) ||
    new Set(householdIds).size !== 1 ||
    !validHouseholdId(householdIds[0]) ||
    ('eventIds' in selection &&
      (!Array.isArray(eventIds) || !eventIds.length || !eventIds.every(validHouseholdId))) ||
    Object.keys(selection).some((k) => !['purpose', 'householdIds', 'eventIds'].includes(k))
  )
    return invalid;
  const id = householdIds[0];
  const existing = await findBatch(weddingId, campaignId);
  if (existing) {
    if (
      existing.recipients[0]?.householdId.toString() !== id ||
      JSON.stringify(existing.eventIds) !== JSON.stringify(eventIds)
    )
      return stale;
    return progress(existing);
  }
  if (await hasUnresolvedSend(weddingId, id, campaignId))
    return {
      ok: false as const,
      status: 409 as const,
      code: 'MAIL_UNRESOLVED',
      message:
        'Check the previous send with your email provider before sending another invitation.',
    };
  const preview = await previewInvitations(account, selection);
  if (!preview.ok) return preview;
  const family = preview.data.recipients[0];
  if (!family || preview.data.campaignId !== campaignId) return stale;
  const sender = invitationSender(account);
  if (!sender) return unavailable;
  return progress(
    await queueBatch(
      weddingId,
      campaignId,
      id,
      family.inviteVersion,
      sender.provider,
      Array.isArray(eventIds) ? eventIds : undefined,
    ),
  );
}

export async function sendNext(
  account: TeamAccount,
  campaignId: string,
  body: Record<string, unknown>,
  origin: string,
) {
  const weddingId = account.membership?.weddingId;
  if (!weddingId) return missing;
  if (!validHouseholdId(campaignId) || body.sequence !== 1 || Object.keys(body).length !== 1)
    return invalid;
  const pending = await findBatch(weddingId, campaignId);
  if (!pending || pending.state !== 'PENDING') return progress(pending);
  const sender = invitationSender(account);
  if (!sender || pending.provider !== sender.provider) return unavailable;
  // Authentication failures leave the queue resumable and issue no guest links.
  const access = sender.provider === 'gmail' ? await gmailAccess(sender.config) : null;
  if (sender.provider === 'gmail' && !access)
    return {
      ...unavailable,
      message: 'Could not connect to Gmail. Reconnect the sender and resume this invitation.',
    };
  const lease = randomUUID();
  const batch = await claimBatch(weddingId, campaignId, lease);
  if (!batch) return progress(await findBatch(weddingId, campaignId));
  const finish = async (result: Parameters<typeof finishBatch>[3]) =>
    progress(await finishBatch(weddingId, campaignId, lease, result));
  const householdId = batch.recipients[0]!.householdId.toString();
  if (await hasUnresolvedSend(weddingId, householdId, campaignId))
    return finish({ status: 'Skipped' });
  const preview = await previewInvitations(account, {
    purpose: 'INVITATION',
    householdIds: [householdId],
    ...(batch.eventIds && { eventIds: batch.eventIds }),
  });
  if (!preview.ok || preview.data.campaignId !== campaignId || !preview.data.recipients[0])
    return finish({ status: 'Skipped' });
  const link = await issueEmailLink(account, preview.data.recipients[0], origin);
  if (!link) return finish({ status: 'Skipped' });
  const message = invitationEmail(preview.data, link.url);
  const key = 'invitation/' + weddingId + '/' + campaignId + '/1';
  if (!(await recordAttempt(weddingId, campaignId, lease, key))) {
    await link.revoke();
    return finish({ status: 'Skipped' });
  }
  const result =
    sender.provider === 'gmail'
      ? await submitGmail(sender.config.from, access!, message)
      : await submitInvitation(sender.config, key, message);
  if (result.status === 'Failed') await link.revoke();
  return finish(result);
}
