import 'server-only';
import { randomUUID } from 'node:crypto';
import { listHouseholds } from '@/modules/households/household.service';
import { validHouseholdId } from '@/modules/households/household.schema';
import { issueEmailLink } from '@/modules/households/household.service';
import { invitationEmail } from '@/modules/mail/email';
import {
  MAX_BATCH_SIZE,
  claimBatch,
  finalizeBatch,
  findCampaignBatches,
  hasUnresolvedSendForAny,
  markRecipientSending,
  queueCampaignBatches,
  recordRecipientOutcome,
  weddingBatches,
} from '@/modules/mail/mail.repository';
import {
  ensureUpdatePermission,
  isMailPurpose,
  previewInvitations,
} from '@/modules/mail/preview.service';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import type {
  CampaignRecipientRow,
  CampaignRecipientsPage,
  CampaignSummary,
  Delivery,
  DeliveryStatus,
  MailPurpose,
} from '@/modules/mail/preview.types';
import { invitationSender } from '@/modules/mail/sender';
import type { TeamAccount } from '@/server/auth/session';
import type { TeamFailure } from '@/server/auth/team-route';
import { gmailAccess, submitGmail } from '@/server/integrations/google/invitation';
import { submitInvitation } from '@/server/integrations/resend/invitation';
import { digest } from '@/server/security/credentials';

type SavedBatch = Awaited<ReturnType<typeof findCampaignBatches>>[number];

const MAX_CAMPAIGN_HOUSEHOLDS = 1000;
const validStatuses = new Set<DeliveryStatus>([
  'Pending',
  'Sending',
  'Sent',
  'Failed',
  'Needs review',
  'Skipped',
]);

const invalid: TeamFailure = {
  ok: false,
  status: 400,
  code: 'INVALID_INPUT',
  message: 'Select at least one valid family to send invitations.',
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
  message: 'Campaign unavailable.',
};
const unavailable: TeamFailure = {
  ok: false,
  status: 409,
  code: 'MAIL_UNAVAILABLE',
  message: 'Check the email sender configuration before sending.',
};

function effectiveRecipientStatus(
  batch: SavedBatch,
  status: DeliveryStatus,
  nowMs: number,
): DeliveryStatus {
  const leaseExpired =
    batch.state === 'PROCESSING' && batch.leaseUntil && batch.leaseUntil.getTime() <= nowMs;
  if (status === 'Sending' && leaseExpired) return 'Needs review';
  if (status === 'Pending' && leaseExpired) return 'Pending';
  return status;
}

function summarizeCampaign(batches: SavedBatch[]): CampaignSummary | null {
  const first = batches[0];
  if (!first) return null;
  const nowMs = Date.now();

  let total = 0;
  let sent = 0;
  let pending = 0;
  let processing = 0;
  let failed = 0;
  let skipped = 0;
  let needsReviewCount = 0;
  let completedBatches = 0;
  let nextSequence: number | null = null;
  let latestSentAt: Date | undefined;

  for (const batch of batches) {
    if (batch.state === 'COMPLETE' || batch.state === 'REVIEW') {
      completedBatches += 1;
    } else if (batch.state === 'PENDING' && nextSequence === null) {
      nextSequence = batch.sequence;
    }

    for (const row of batch.recipients) {
      total += 1;
      const status = effectiveRecipientStatus(batch, row.status, nowMs);
      if (status === 'Sent') {
        sent += 1;
        if (row.sentAt && (!latestSentAt || row.sentAt.getTime() > latestSentAt.getTime())) {
          latestSentAt = row.sentAt;
        }
      } else if (status === 'Pending') pending += 1;
      else if (status === 'Sending') processing += 1;
      else if (status === 'Failed') failed += 1;
      else if (status === 'Skipped') skipped += 1;
      else if (status === 'Needs review') needsReviewCount += 1;
    }
  }

  // Keep single-recipient `status` for existing single-family UI and integration tests.
  const singleStatus =
    total === 1 && first.recipients[0]
      ? effectiveRecipientStatus(first, first.recipients[0].status, nowMs)
      : undefined;

  return {
    campaignId: first.campaignId.toString(),
    provider: first.provider,
    purpose: first.purpose as MailPurpose,
    ...(first.eventIds?.length && { eventIds: first.eventIds }),
    ...(singleStatus && { status: singleStatus }),
    total,
    sent,
    pending,
    processing,
    failed,
    skipped,
    needsReview: needsReviewCount > 0,
    needsReviewCount,
    batchCount: first.batchCount ?? batches.length,
    completedBatches,
    nextSequence,
    ...(first.retryOfCampaignId && {
      retryOfCampaignId: first.retryOfCampaignId.toString(),
    }),
    createdAt: first.createdAt.toISOString(),
    ...(latestSentAt && { sentAt: latestSentAt.toISOString() }),
  };
}

function selectionFingerprint(
  purpose: string,
  householdIds: string[],
  eventIds?: string[],
): string {
  const sortedHouseholds = [...new Set(householdIds)].sort();
  const sortedEvents = eventIds?.length ? [...new Set(eventIds)].sort() : null;
  return digest(
    JSON.stringify({ purpose, householdIds: sortedHouseholds, eventIds: sortedEvents }),
  );
}

export async function invitationHistory(account: TeamAccount): Promise<Record<string, Delivery>> {
  const history: Record<string, Delivery> = {};
  if (!account.membership) return history;
  const nowMs = Date.now();
  // Only INVITATION campaigns drive the Invitation status column; reminders and updates stay in campaign history.
  for (const batch of await weddingBatches(account.membership.weddingId, 'INVITATION')) {
    for (const row of batch.recipients) {
      const id = row.householdId.toString();
      const status = effectiveRecipientStatus(batch, row.status, nowMs);
      const item: Delivery = {
        provider: batch.provider,
        status,
        campaignId: batch.campaignId.toString(),
        ...(row.sentAt && { sentAt: row.sentAt.toISOString() }),
      };
      const latest = (history[id] ??= item);
      if (item.sentAt && !latest.sentAt) latest.sentAt = item.sentAt;
    }
  }
  return history;
}

export async function listCampaigns(
  account: TeamAccount,
  limit = 25,
): Promise<TeamFailure | { ok: true; data: { items: CampaignSummary[] } }> {
  const weddingId = account.membership?.weddingId;
  if (!weddingId) return missing;

  const grouped = new Map<string, SavedBatch[]>();
  for (const batch of await weddingBatches(weddingId)) {
    const key = batch.campaignId.toString();
    const list = grouped.get(key) ?? [];
    list.push(batch);
    grouped.set(key, list);
  }

  const summaries: CampaignSummary[] = [];
  for (const batches of grouped.values()) {
    batches.sort((a, b) => a.sequence - b.sequence);
    const summary = summarizeCampaign(batches);
    if (summary) summaries.push(summary);
  }
  summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return { ok: true, data: { items: summaries.slice(0, Math.min(100, Math.max(1, limit))) } };
}

export async function getCampaign(
  account: TeamAccount,
  campaignId: string,
): Promise<TeamFailure | { ok: true; data: CampaignSummary }> {
  const weddingId = account.membership?.weddingId;
  if (!weddingId) return missing;
  if (!validHouseholdId(campaignId)) return invalid;
  const batches = await findCampaignBatches(weddingId, campaignId);
  const summary = summarizeCampaign(batches);
  return summary ? { ok: true, data: summary } : missing;
}

export async function getCampaignRecipients(
  account: TeamAccount,
  campaignId: string,
  params: URLSearchParams,
): Promise<TeamFailure | { ok: true; data: CampaignRecipientsPage }> {
  const weddingId = account.membership?.weddingId;
  if (!weddingId) return missing;
  if (!validHouseholdId(campaignId)) return invalid;

  const rawStatus = params.get('status') ?? '';
  if (rawStatus && !validStatuses.has(rawStatus as DeliveryStatus)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'Unsupported status filter.',
    };
  }
  const limitRaw = params.get('limit');
  const limit = limitRaw ? Number(limitRaw) : 25;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'Limit must be between 1 and 100.',
    };
  }
  const offsetRaw = params.get('offset');
  const offset = offsetRaw ? Number(offsetRaw) : 0;
  if (!Number.isSafeInteger(offset) || offset < 0) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'Invalid pagination offset.',
    };
  }

  const [batches, householdResult] = await Promise.all([
    findCampaignBatches(weddingId, campaignId),
    listHouseholds(account),
  ]);
  if (!batches.length) return missing;

  const householdById = new Map(
    householdResult.ok ? householdResult.data.items.map((item) => [item.id, item]) : [],
  );
  const nowMs = Date.now();
  const rows: CampaignRecipientRow[] = [];

  for (const batch of batches) {
    for (const row of batch.recipients) {
      const status = effectiveRecipientStatus(batch, row.status, nowMs);
      if (rawStatus && status !== rawStatus) continue;
      const householdId = row.householdId.toString();
      const household = householdById.get(householdId);
      rows.push({
        householdId,
        name: household?.contactName ?? 'Removed family',
        ...(household?.email && { email: household.email }),
        sequence: batch.sequence,
        status,
        ...(row.sentAt && { sentAt: row.sentAt.toISOString() }),
        ...(row.errorReason && { errorReason: row.errorReason }),
      });
    }
  }

  const sliced = rows.slice(offset, offset + limit);
  const nextOffset = offset + sliced.length < rows.length ? offset + sliced.length : null;
  return { ok: true, data: { items: sliced, total: rows.length, nextOffset } };
}

export async function confirmInvitation(
  account: TeamAccount,
  body: Record<string, unknown>,
): Promise<TeamFailure | { ok: true; data: CampaignSummary }> {
  const weddingId = account.membership?.weddingId;
  if (!weddingId) return missing;

  const { campaignId, ...selection } = body;
  const { householdIds, eventIds, purpose } = selection;

  if (
    !validHouseholdId(campaignId) ||
    !isMailPurpose(purpose) ||
    purpose === 'THANKS' ||
    !Array.isArray(householdIds) ||
    householdIds.length === 0 ||
    householdIds.length > MAX_CAMPAIGN_HOUSEHOLDS ||
    !householdIds.every(validHouseholdId) ||
    ('eventIds' in selection &&
      (!Array.isArray(eventIds) || !eventIds.length || !eventIds.every(validHouseholdId))) ||
    Object.keys(selection).some((k) => !['purpose', 'householdIds', 'eventIds'].includes(k))
  ) {
    return invalid;
  }

  const uniqueHouseholds = [...new Set(householdIds as string[])];
  const validEventIds = Array.isArray(eventIds) ? (eventIds as string[]) : undefined;
  if (purpose === 'UPDATE' && !validEventIds?.length) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'Select at least one affected wedding function for a schedule update.',
    };
  }
  const fingerprint = selectionFingerprint(purpose, uniqueHouseholds, validEventIds);

  const existingBatches = await findCampaignBatches(weddingId, campaignId);
  if (existingBatches.length) {
    const first = existingBatches[0]!;
    if (first.purpose !== purpose) return stale;
    if (purpose === 'UPDATE' && validEventIds?.length) {
      const meta = await readWorkspaceMeta(account);
      if (meta) {
        const denied = await ensureUpdatePermission(account, validEventIds, meta.details.timeZone);
        if (denied) return denied;
      }
    }
    const existingIds = existingBatches
      .flatMap((batch) => batch.recipients.map((r) => r.householdId.toString()))
      .sort();
    const matchesFingerprint = first.selectionDigest
      ? first.selectionDigest === fingerprint
      : JSON.stringify(existingIds) === JSON.stringify([...uniqueHouseholds].sort()) &&
        JSON.stringify(first.eventIds ? [...first.eventIds].sort() : null) ===
          JSON.stringify(validEventIds ? [...new Set(validEventIds)].sort() : null);

    if (!matchesFingerprint) return stale;
    const summary = summarizeCampaign(existingBatches);
    return summary ? { ok: true, data: summary } : missing;
  }

  const preview = await previewInvitations(account, {
    purpose,
    householdIds: uniqueHouseholds,
    ...(validEventIds && { eventIds: validEventIds }),
  });
  if (!preview.ok) return preview;
  if (!preview.data.recipients.length || preview.data.campaignId !== campaignId) return stale;

  const eligibleIds = preview.data.recipients.map((r) => r.id);
  if (await hasUnresolvedSendForAny(weddingId, eligibleIds, campaignId)) {
    return {
      ok: false,
      status: 409,
      code: 'MAIL_UNRESOLVED',
      message:
        'One or more selected families have an unresolved send. Check your email provider before sending again.',
    };
  }

  const sender = invitationSender(account);
  if (!sender) return unavailable;

  const queued = await queueCampaignBatches({
    weddingId,
    campaignId,
    provider: sender.provider,
    purpose,
    recipients: preview.data.recipients.map((r) => ({
      householdId: r.id,
      inviteVersion: r.inviteVersion,
    })),
    selectionDigest: fingerprint,
    ...(validEventIds && { eventIds: validEventIds }),
  });
  const summary = summarizeCampaign(queued);
  return summary ? { ok: true, data: summary } : missing;
}

export async function sendNext(
  account: TeamAccount,
  campaignId: string,
  body: Record<string, unknown>,
  origin: string,
): Promise<TeamFailure | { ok: true; data: CampaignSummary }> {
  const weddingId = account.membership?.weddingId;
  if (!weddingId) return missing;
  const seq = body.sequence;
  if (
    !validHouseholdId(campaignId) ||
    typeof seq !== 'number' ||
    !Number.isSafeInteger(seq) ||
    seq < 1 ||
    Object.keys(body).length !== 1
  ) {
    return invalid;
  }

  const allBatches = await findCampaignBatches(weddingId, campaignId);
  if (!allBatches.length) return missing;

  const target = allBatches.find((b) => b.sequence === seq);
  if (!target) return missing;

  // Replay of an already claimed/finished batch returns saved progress without resending.
  if (target.state !== 'PENDING') {
    const summary = summarizeCampaign(allBatches);
    return summary ? { ok: true, data: summary } : missing;
  }

  // Enforce sequential order so sequence 10 cannot jump ahead of pending sequence 9.
  const earlierPending = allBatches.find((b) => b.sequence < seq && b.state === 'PENDING');
  if (earlierPending) {
    const summary = summarizeCampaign(allBatches);
    return summary ? { ok: true, data: summary } : missing;
  }

  const targetPurpose = target.purpose as MailPurpose;
  if (targetPurpose === 'UPDATE' && target.eventIds?.length) {
    const meta = await readWorkspaceMeta(account);
    if (meta) {
      const denied = await ensureUpdatePermission(account, target.eventIds, meta.details.timeZone);
      if (denied) return denied;
    }
  }

  const sender = invitationSender(account);
  if (!sender || target.provider !== sender.provider) return unavailable;

  // Refresh Gmail OAuth once before claiming so auth failures leave the batch resumable.
  const access = sender.provider === 'gmail' ? await gmailAccess(sender.config) : null;
  if (sender.provider === 'gmail' && !access) {
    return {
      ...unavailable,
      message: 'Could not connect to Gmail. Reconnect the sender and resume this campaign.',
    };
  }

  const lease = randomUUID();
  const claimed = await claimBatch(weddingId, campaignId, seq, lease, target.recipients.length);
  if (!claimed) {
    const summary = summarizeCampaign(await findCampaignBatches(weddingId, campaignId));
    return summary ? { ok: true, data: summary } : missing;
  }

  const claimedPurpose = claimed.purpose as MailPurpose;
  let anyNeedsReview = false;
  for (let i = 0; i < claimed.recipients.length; i += 1) {
    const row = claimed.recipients[i]!;
    const householdId = row.householdId.toString();

    if (await hasUnresolvedSendForAny(weddingId, [householdId], campaignId)) {
      await recordRecipientOutcome(weddingId, campaignId, seq, lease, i, {
        status: 'Skipped',
        errorReason: 'Previous send still unresolved',
      });
      continue;
    }

    const preview = await previewInvitations(account, {
      purpose: claimedPurpose,
      householdIds: [householdId],
      ...(claimed.eventIds?.length && { eventIds: claimed.eventIds }),
    });
    if (!preview.ok && preview.status === 403) {
      await recordRecipientOutcome(weddingId, campaignId, seq, lease, i, {
        status: 'Skipped',
        errorReason: 'Admin permission required for live update',
      });
      continue;
    }
    const recipient = preview.ok ? preview.data.recipients[0] : undefined;
    if (!preview.ok || !recipient) {
      const excludedReason = preview.ok ? preview.data.excluded[0]?.reason : undefined;
      const errorReason =
        claimedPurpose === 'REMINDER' && excludedReason === 'Already responded'
          ? 'All invited functions answered'
          : (excludedReason ?? 'Eligibility changed before send');
      await recordRecipientOutcome(weddingId, campaignId, seq, lease, i, {
        status: 'Skipped',
        errorReason,
      });
      continue;
    }
    // Preserve strict single-family stale-data check for legacy single INVITATION sends.
    if (
      claimedPurpose === 'INVITATION' &&
      claimed.sequence === 1 &&
      (claimed.batchCount ?? 1) === 1 &&
      claimed.recipients.length === 1 &&
      preview.data.campaignId !== campaignId
    ) {
      await recordRecipientOutcome(weddingId, campaignId, seq, lease, i, {
        status: 'Skipped',
        errorReason: 'Details changed before send',
      });
      continue;
    }

    const link = await issueEmailLink(account, recipient, origin);
    if (!link) {
      await recordRecipientOutcome(weddingId, campaignId, seq, lease, i, {
        status: 'Skipped',
        errorReason: 'Could not issue private link',
      });
      continue;
    }

    const isLegacySingle =
      claimedPurpose === 'INVITATION' &&
      claimed.sequence === 1 &&
      (claimed.batchCount ?? 1) === 1 &&
      claimed.recipients.length === 1;
    const keyPrefix = claimedPurpose.toLowerCase();
    const sendKey = isLegacySingle
      ? `invitation/${weddingId}/${campaignId}/1`
      : `${keyPrefix}/${weddingId}/${campaignId}/${seq}/${i}`;

    const locked = await markRecipientSending(weddingId, campaignId, seq, lease, i, sendKey);
    if (!locked) {
      await link.revoke();
      anyNeedsReview = true;
      break;
    }

    const message = invitationEmail(preview.data, link.url);
    const result =
      sender.provider === 'gmail'
        ? await submitGmail(sender.config.from, access!, message)
        : await submitInvitation(sender.config, sendKey, message);

    if (result.status === 'Failed') {
      await link.revoke();
      await recordRecipientOutcome(weddingId, campaignId, seq, lease, i, {
        status: 'Failed',
        errorReason: 'Provider rejected the message',
      });
    } else if (result.status === 'Needs review') {
      anyNeedsReview = true;
      await recordRecipientOutcome(weddingId, campaignId, seq, lease, i, {
        status: 'Needs review',
        errorReason: 'Uncertain provider response',
      });
    } else {
      await recordRecipientOutcome(weddingId, campaignId, seq, lease, i, result);
    }
  }

  await finalizeBatch(weddingId, campaignId, seq, lease, anyNeedsReview);
  const summary = summarizeCampaign(await findCampaignBatches(weddingId, campaignId));
  return summary ? { ok: true, data: summary } : missing;
}

export async function retryFailedCampaign(
  account: TeamAccount,
  sourceCampaignId: string,
  body: Record<string, unknown>,
): Promise<TeamFailure | { ok: true; data: CampaignSummary }> {
  const weddingId = account.membership?.weddingId;
  if (!weddingId) return missing;

  const { campaignId, householdIds } = body;
  if (
    !validHouseholdId(sourceCampaignId) ||
    !validHouseholdId(campaignId) ||
    (householdIds !== undefined &&
      (!Array.isArray(householdIds) ||
        !householdIds.length ||
        householdIds.length > MAX_BATCH_SIZE * 20 ||
        !householdIds.every(validHouseholdId))) ||
    Object.keys(body).some((k) => !['campaignId', 'householdIds'].includes(k))
  ) {
    return invalid;
  }

  // Idempotent replay if retry campaignId was already created.
  const existingRetry = await findCampaignBatches(weddingId, campaignId);
  if (existingRetry.length) {
    const first = existingRetry[0]!;
    if (first.retryOfCampaignId?.toString() !== sourceCampaignId) return stale;
    const summary = summarizeCampaign(existingRetry);
    return summary ? { ok: true, data: summary } : missing;
  }

  const sourceBatches = await findCampaignBatches(weddingId, sourceCampaignId);
  if (!sourceBatches.length) return missing;

  const failedIds = new Set<string>();
  for (const batch of sourceBatches) {
    for (const row of batch.recipients) {
      if (row.status === 'Failed') {
        failedIds.add(row.householdId.toString());
      }
    }
  }
  const requested = Array.isArray(householdIds)
    ? [...new Set(householdIds as string[])]
    : [...failedIds];

  if (!requested.length || requested.some((id) => !failedIds.has(id))) {
    return {
      ok: false,
      status: 409,
      code: 'RETRY_INVALID',
      message: 'Only confirmed failed families can be retried.',
    };
  }

  const sourcePurpose = sourceBatches[0]!.purpose as MailPurpose;
  const eventIds = sourceBatches[0]!.eventIds?.length ? sourceBatches[0]!.eventIds : undefined;
  const preview = await previewInvitations(account, {
    purpose: sourcePurpose,
    householdIds: requested,
    ...(eventIds && { eventIds }),
  });
  if (!preview.ok) return preview;
  if (!preview.data.recipients.length) {
    return {
      ok: false,
      status: 409,
      code: 'NO_ELIGIBLE',
      message: 'None of the failed families are currently eligible. Check their email addresses.',
    };
  }

  const sender = invitationSender(account);
  if (!sender) return unavailable;

  const fingerprint = selectionFingerprint(
    sourcePurpose,
    preview.data.recipients.map((r) => r.id),
    eventIds,
  );
  const queued = await queueCampaignBatches({
    weddingId,
    campaignId,
    provider: sender.provider,
    purpose: sourcePurpose,
    recipients: preview.data.recipients.map((r) => ({
      householdId: r.id,
      inviteVersion: r.inviteVersion,
    })),
    selectionDigest: fingerprint,
    retryOfCampaignId: sourceCampaignId,
    ...(eventIds && { eventIds }),
  });
  const summary = summarizeCampaign(queued);
  return summary ? { ok: true, data: summary } : missing;
}
