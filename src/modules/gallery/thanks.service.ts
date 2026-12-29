import 'server-only';
import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import { listAlbums, listGalleryLinks, createGalleryLink } from '@/modules/gallery/photo.service';
import { GALLERY_EXPIRY_WARNING_DAYS } from '@/modules/gallery/photo.types';
import { buildThanksEmail } from '@/modules/gallery/thanks-email';
import {
  parseThankYouMessage,
  parseThanksPreview,
  parseThanksSend,
  validThanksCampaignId,
} from '@/modules/gallery/thanks.schema';
import type {
  ThanksDispatchResult,
  ThanksHouseholdOption,
  ThanksOverviewData,
  ThanksPreviewData,
  ThanksRecipientRow,
  ThanksServiceResult,
} from '@/modules/gallery/thanks.types';
import { findHouseholds } from '@/modules/households/household.repository';
import { cleanEmail } from '@/modules/households/household.schema';
import {
  MAX_BATCH_SIZE,
  claimBatch,
  finalizeBatch,
  findCampaignBatches,
  markRecipientSending,
  queueCampaignBatches,
  recordRecipientOutcome,
  weddingBatches,
} from '@/modules/mail/mail.repository';
import type { CampaignSummary, DeliveryStatus } from '@/modules/mail/preview.types';
import { invitationSender } from '@/modules/mail/sender';
import { Wedding } from '@/modules/onboarding/onboarding.model';
import { readWedding } from '@/modules/onboarding/onboarding.repository';
import type { TeamAccount } from '@/server/auth/session';
import { gmailAccess, submitGmail } from '@/server/integrations/google/invitation';
import { submitInvitation } from '@/server/integrations/resend/invitation';
import { connectMongoDB } from '@/server/mongodb';
import { digest } from '@/server/security/credentials';

type SavedBatch = Awaited<ReturnType<typeof findCampaignBatches>>[number];
type MailSubmitResult =
  { ok: true; id: string } | { ok: false; retryable: boolean; reason: string };
export type ThanksMailSenderFn = (
  payload: ReturnType<typeof buildThanksEmail>,
  idempotencyKey: string,
) => Promise<MailSubmitResult>;

const DEFAULT_THANK_YOU =
  'Thank you from the bottom of our hearts for celebrating with us and filling our wedding with joy, laughter, and blessings. We are delighted to share our wedding memories with you.';

function isValidEmail(raw: string): boolean {
  const cleaned = cleanEmail(raw);
  return Boolean(cleaned);
}

function weddingDisplayName(wedding: NonNullable<Awaited<ReturnType<typeof readWedding>>>) {
  const bride = wedding.couple?.brideName?.trim() || '';
  const groom = wedding.couple?.groomName?.trim() || '';
  if (bride && groom) return `${bride} & ${groom}’s Wedding`;
  if (bride || groom) return `${bride || groom}’s Wedding`;
  return 'Our Wedding';
}

function defaultExpiresIso(galleryEndAt: Date | undefined): string {
  const thirtyDays = Date.now() + 30 * 86_400_000;
  if (galleryEndAt && galleryEndAt.getTime() < thirtyDays) {
    return galleryEndAt.toISOString();
  }
  return new Date(thirtyDays).toISOString();
}

function expiryMeta(galleryEndAt: Date | undefined) {
  if (!galleryEndAt) return { galleryEndAt: null, isExpired: false, expiringSoon: false };
  const diff = galleryEndAt.getTime() - Date.now();
  return {
    galleryEndAt: galleryEndAt.toISOString(),
    isExpired: diff <= 0,
    expiringSoon: diff > 0 && diff <= GALLERY_EXPIRY_WARNING_DAYS * 86_400_000,
  };
}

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
    if (batch.state === 'COMPLETE' || batch.state === 'REVIEW') completedBatches += 1;
    else if (batch.state === 'PENDING' && nextSequence === null) nextSequence = batch.sequence;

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

  let status: DeliveryStatus = 'Pending';
  if (processing > 0) status = 'Sending';
  else if (needsReviewCount > 0) status = 'Needs review';
  else if (pending > 0) status = 'Pending';
  else if (failed > 0 && sent === 0) status = 'Failed';
  else if (skipped === total && total > 0) status = 'Skipped';
  else if (sent > 0) status = 'Sent';

  return {
    campaignId: first.campaignId.toString(),
    provider: first.provider,
    purpose: 'THANKS',
    status,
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
    ...(first.retryOfCampaignId && { retryOfCampaignId: first.retryOfCampaignId.toString() }),
    createdAt: first.createdAt.toISOString(),
    ...(latestSentAt && { sentAt: latestSentAt.toISOString() }),
  };
}

function summarizeAllCampaigns(batches: SavedBatch[]): CampaignSummary[] {
  const grouped = new Map<string, SavedBatch[]>();
  for (const batch of batches) {
    const id = batch.campaignId.toString();
    const list = grouped.get(id) ?? [];
    list.push(batch);
    grouped.set(id, list);
  }
  const summaries: CampaignSummary[] = [];
  for (const group of grouped.values()) {
    group.sort((a, b) => a.sequence - b.sequence);
    const summary = summarizeCampaign(group);
    if (summary) summaries.push(summary);
  }
  return summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function resolveScope(account: TeamAccount) {
  if (!account.membership || account.localOnly) {
    return {
      ok: false as const,
      status: 403 as const,
      code: 'WEDDING_REQUIRED',
      message: 'Sign in with a verified wedding account to manage thank-you messages.',
    };
  }
  const wedding = await readWedding(account.membership.weddingId);
  if (!wedding) {
    return { ok: false as const, status: 404 as const, code: 'NOT_FOUND', message: 'Not found.' };
  }
  return { ok: true as const, weddingId: account.membership.weddingId, wedding };
}

function buildSelectionDigest(input: {
  weddingId: string;
  householdIds: string[];
  subject: string;
  message: string;
  expiresAt: string;
  allowUpload: boolean;
}) {
  return digest(
    JSON.stringify({
      purpose: 'THANKS',
      weddingId: input.weddingId,
      householdIds: [...input.householdIds].sort(),
      subject: input.subject,
      message: input.message,
      expiresAt: input.expiresAt,
      allowUpload: input.allowUpload,
    }),
  );
}

export async function getThanksOverview(
  account: TeamAccount,
): Promise<ThanksServiceResult<ThanksOverviewData>> {
  const scope = await resolveScope(account);
  if (!scope.ok) return scope;

  const [albumsRes, linksRes, households, thanksBatches] = await Promise.all([
    listAlbums({ scope: 'TEAM', account }),
    listGalleryLinks(account),
    findHouseholds(scope.weddingId),
    weddingBatches(scope.weddingId, 'THANKS'),
  ]);

  const sentSet = new Set<string>();
  for (const batch of thanksBatches) {
    for (const row of batch.recipients) {
      if (row.status === 'Sent') sentSet.add(row.householdId.toString());
    }
  }

  const options: ThanksHouseholdOption[] = households.map((h) => {
    const email = h.email?.trim() || '';
    const okEmail = Boolean(email && isValidEmail(email));
    return {
      id: h.id,
      name: h.contactName,
      ...(email && { email }),
      eligible: okEmail,
      ...(!email && { issue: 'Missing email address' }),
      ...(email && !okEmail && { issue: 'Invalid email address' }),
      alreadySent: sentSet.has(h.id),
    };
  });

  const sender = invitationSender(account);
  const exp = expiryMeta(scope.wedding.galleryEndAt ?? undefined);
  const albums = albumsRes.ok ? albumsRes.data.albums : [];
  const publishedMessage = scope.wedding.site?.published?.thankYou?.trim() || '';

  return {
    ok: true,
    data: {
      weddingName: weddingDisplayName(scope.wedding),
      thankYouMessage: publishedMessage || DEFAULT_THANK_YOU,
      hasPublishedMessage: Boolean(publishedMessage),
      publishedAt: scope.wedding.site?.publishedAt
        ? scope.wedding.site.publishedAt.toISOString()
        : null,
      galleryEndAt: exp.galleryEndAt,
      isExpired: exp.isExpired,
      expiringSoon: exp.expiringSoon,
      albumCount: albums.length,
      approvedPhotoCount: albums.reduce((sum, album) => sum + album.approvedCount, 0),
      senderConfigured: Boolean(sender),
      senderProvider: sender ? sender.provider : null,
      households: options,
      eligibleCount: options.filter((o) => o.eligible).length,
      flaggedCount: options.filter((o) => !o.eligible).length,
      sentCount: sentSet.size,
      links: linksRes.ok ? linksRes.data.items : [],
      campaigns: summarizeAllCampaigns(thanksBatches),
    },
  };
}

/**
 * Publish or update the couple's thank-you note on Wedding.site.published.thankYou.
 * Reuses the existing published wedding site field so /gallery#token=... displays it immediately.
 */
export async function publishThankYouMessage(
  account: TeamAccount,
  rawInput: unknown,
): Promise<ThanksServiceResult<{ message: string; publishedAt: string }>> {
  const scope = await resolveScope(account);
  if (!scope.ok) return scope;

  const parsed = parseThankYouMessage(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.error,
    };
  }

  await connectMongoDB();
  const existingPublished = scope.wedding.site?.published;
  const now = new Date();
  const updated = existingPublished?.templateKey
    ? await Wedding.updateOne(
        { _id: scope.weddingId, state: { $in: ['DRAFT', 'ACTIVE'] } },
        {
          $set: {
            'site.published.thankYou': parsed.data.message,
            'site.draft.thankYou': parsed.data.message,
            'site.publishedAt': now,
          },
          $inc: { rev: 1 },
        },
        { runValidators: true },
      )
    : await Wedding.updateOne(
        { _id: scope.weddingId, state: { $in: ['DRAFT', 'ACTIVE'] } },
        {
          $set: {
            'site.published': {
              templateKey: scope.wedding.site?.draft?.templateKey ?? 'classic',
              theme: scope.wedding.site?.draft?.theme ?? 'forest',
              couple: {
                ...(scope.wedding.couple?.brideName && {
                  brideName: scope.wedding.couple.brideName,
                }),
                ...(scope.wedding.couple?.groomName && {
                  groomName: scope.wedding.couple.groomName,
                }),
              },
              ...(scope.wedding.site?.draft?.intro && { intro: scope.wedding.site.draft.intro }),
              thankYou: parsed.data.message,
            },
            'site.publishedAt': now,
          },
          $inc: { rev: 1 },
        },
        { runValidators: true },
      );

  if (updated.matchedCount !== 1) {
    return {
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      message: 'Could not save thank-you message.',
    };
  }

  return {
    ok: true,
    data: { message: parsed.data.message, publishedAt: now.toISOString() },
  };
}

/**
 * Preview eligible households and flagged addresses before sending.
 * Never creates a gallery link and never sends an email.
 */
export async function previewThanksCampaign(
  account: TeamAccount,
  rawInput: unknown,
): Promise<ThanksServiceResult<ThanksPreviewData>> {
  const scope = await resolveScope(account);
  if (!scope.ok) return scope;

  const exp = expiryMeta(scope.wedding.galleryEndAt ?? undefined);
  if (exp.isExpired) {
    return {
      ok: false,
      status: 410,
      code: 'GALLERY_EXPIRED',
      message: 'This wedding photo gallery has expired and can no longer be shared.',
    };
  }

  const parsed = parseThanksPreview(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.error,
    };
  }

  const uniqueIds = [...new Set(parsed.data.householdIds)];
  const [households, albumsRes] = await Promise.all([
    findHouseholds(scope.weddingId),
    listAlbums({ scope: 'TEAM', account }),
  ]);
  const byId = new Map(households.map((h) => [h.id, h]));

  const recipients: ThanksPreviewData['recipients'] = [];
  const excluded: ThanksPreviewData['excluded'] = [];

  for (const id of uniqueIds) {
    const h = byId.get(id);
    if (!h) continue;
    const email = h.email?.trim() || '';
    if (!email) {
      excluded.push({ id: h.id, name: h.contactName, reason: 'Missing email address' });
      continue;
    }
    if (!isValidEmail(email)) {
      excluded.push({ id: h.id, name: h.contactName, reason: 'Invalid email address' });
      continue;
    }
    recipients.push({ id: h.id, name: h.contactName, email });
  }

  const weddingName = weddingDisplayName(scope.wedding);
  const subject = parsed.data.subject ?? `Thank you & wedding photos — ${weddingName}`;
  const message =
    parsed.data.message ?? (scope.wedding.site?.published?.thankYou?.trim() || DEFAULT_THANK_YOU);

  const rawExpires =
    parsed.data.expiresAt ?? defaultExpiresIso(scope.wedding.galleryEndAt ?? undefined);
  const cappedExpires =
    scope.wedding.galleryEndAt &&
    new Date(rawExpires).getTime() > scope.wedding.galleryEndAt.getTime()
      ? scope.wedding.galleryEndAt.toISOString()
      : rawExpires;

  const albums = albumsRes.ok ? albumsRes.data.albums : [];
  const approvedAlbums = albums.filter((a) => a.approvedCount > 0);
  const allowUpload = parsed.data.allowUpload === true;
  const campaignId = new Types.ObjectId().toString();
  const selectionDigest = buildSelectionDigest({
    weddingId: scope.weddingId,
    householdIds: recipients.map((r) => r.id),
    subject,
    message,
    expiresAt: cappedExpires,
    allowUpload,
  });

  return {
    ok: true,
    data: {
      campaignId,
      selectionDigest,
      weddingName,
      subject,
      message,
      galleryEndAt: exp.galleryEndAt,
      albumNames: (approvedAlbums.length ? approvedAlbums : albums).map((a) => a.name),
      approvedPhotoCount: albums.reduce((sum, a) => sum + a.approvedCount, 0),
      eligibleCount: recipients.length,
      recipients,
      excluded,
      expiresAt: cappedExpires,
      allowUpload,
    },
  };
}

async function runThanksBatch(params: {
  account: TeamAccount;
  weddingId: string;
  campaignId: string;
  sequence: number;
  subject: string;
  message: string;
  galleryUrl: string;
  galleryEndAt: string | null;
  albumNames: string[];
  approvedPhotoCount: number;
  senderOverride?: ThanksMailSenderFn;
}): Promise<ThanksServiceResult<ThanksDispatchResult>> {
  const batches = await findCampaignBatches(params.weddingId, params.campaignId);
  const target = batches.find((b) => b.sequence === params.sequence);
  if (!target) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Campaign batch not found.' };
  }

  let sendFn: ThanksMailSenderFn;
  if (params.senderOverride) {
    sendFn = params.senderOverride;
  } else {
    const sender = invitationSender(params.account);
    if (!sender) {
      return {
        ok: false,
        status: 409,
        code: 'MAIL_UNAVAILABLE',
        message: 'Check the email sender configuration before sending.',
      };
    }
    if (sender.provider === 'gmail') {
      const accessToken = await gmailAccess(sender.config);
      if (!accessToken) {
        return {
          ok: false,
          status: 409,
          code: 'MAIL_UNAVAILABLE',
          message: 'Gmail sender connection expired. Reconnect Gmail before sending.',
        };
      }
      sendFn = async (payload) => {
        const res = await submitGmail(sender.config.from, accessToken, payload);
        if (res.status === 'Sent') return { ok: true, id: res.providerId };
        return {
          ok: false,
          retryable: res.status === 'Needs review',
          reason:
            res.status === 'Needs review' ? 'Uncertain Gmail delivery' : 'Gmail rejected send',
        };
      };
    } else {
      sendFn = async (payload, key) => {
        const res = await submitInvitation(sender.config, key, payload);
        if (res.status === 'Sent') return { ok: true, id: res.providerId };
        return {
          ok: false,
          retryable: res.status === 'Needs review',
          reason:
            res.status === 'Needs review' ? 'Uncertain Resend delivery' : 'Resend rejected send',
        };
      };
    }
  }

  const leaseId = randomUUID();
  const claimed = await claimBatch(
    params.weddingId,
    params.campaignId,
    params.sequence,
    leaseId,
    target.recipients.length,
  );
  if (!claimed) {
    const summary = summarizeCampaign(batches);
    return {
      ok: true,
      data: {
        campaign: summary!,
        batchSent: 0,
        batchFailed: 0,
        batchSkipped: 0,
        batchNeedsReview: 0,
      },
    };
  }

  const [wedding, households] = await Promise.all([
    readWedding(params.weddingId),
    findHouseholds(params.weddingId),
  ]);
  const byId = new Map(households.map((h) => [h.id, h]));
  const weddingName = wedding ? weddingDisplayName(wedding) : 'Our Wedding';

  let batchSent = 0;
  let batchFailed = 0;
  let batchSkipped = 0;
  let batchNeedsReview = 0;
  let hadUncertain = false;

  for (let i = 0; i < claimed.recipients.length; i += 1) {
    const row = claimed.recipients[i]!;
    if (row.status !== 'Pending') continue;

    // Recheck gallery expiry before each dispatch.
    if (wedding?.galleryEndAt && wedding.galleryEndAt.getTime() <= Date.now()) {
      await recordRecipientOutcome(
        params.weddingId,
        params.campaignId,
        params.sequence,
        leaseId,
        i,
        { status: 'Skipped', errorReason: 'Gallery expired before dispatch.' },
      );
      batchSkipped += 1;
      continue;
    }

    const household = byId.get(row.householdId.toString());
    const email = household?.email?.trim() || '';
    if (!household || !email || !isValidEmail(email)) {
      await recordRecipientOutcome(
        params.weddingId,
        params.campaignId,
        params.sequence,
        leaseId,
        i,
        { status: 'Skipped', errorReason: 'Household email is no longer valid.' },
      );
      batchSkipped += 1;
      continue;
    }

    const sendKey = `thanks:${params.campaignId}:${row.householdId.toString()}`;
    const locked = await markRecipientSending(
      params.weddingId,
      params.campaignId,
      params.sequence,
      leaseId,
      i,
      sendKey,
    );
    if (!locked) {
      hadUncertain = true;
      break;
    }

    const payload = buildThanksEmail({
      to: email,
      householdName: household.contactName,
      weddingName,
      subject: params.subject,
      message: params.message,
      galleryUrl: params.galleryUrl,
      galleryEndAt: params.galleryEndAt,
      albumNames: params.albumNames,
      approvedPhotoCount: params.approvedPhotoCount,
    });

    try {
      const outcome = await sendFn(payload, sendKey);
      if (outcome.ok) {
        await recordRecipientOutcome(
          params.weddingId,
          params.campaignId,
          params.sequence,
          leaseId,
          i,
          { status: 'Sent', providerId: outcome.id },
        );
        batchSent += 1;
      } else if (outcome.retryable) {
        await recordRecipientOutcome(
          params.weddingId,
          params.campaignId,
          params.sequence,
          leaseId,
          i,
          { status: 'Needs review', errorReason: outcome.reason.slice(0, 160) },
        );
        batchNeedsReview += 1;
        hadUncertain = true;
      } else {
        await recordRecipientOutcome(
          params.weddingId,
          params.campaignId,
          params.sequence,
          leaseId,
          i,
          { status: 'Failed', errorReason: outcome.reason.slice(0, 160) },
        );
        batchFailed += 1;
      }
    } catch {
      await recordRecipientOutcome(
        params.weddingId,
        params.campaignId,
        params.sequence,
        leaseId,
        i,
        {
          status: 'Needs review',
          errorReason: 'Uncertain delivery result; reconcile before retry.',
        },
      );
      batchNeedsReview += 1;
      hadUncertain = true;
    }
  }

  await finalizeBatch(params.weddingId, params.campaignId, params.sequence, leaseId, hadUncertain);

  const updatedBatches = await findCampaignBatches(params.weddingId, params.campaignId);
  return {
    ok: true,
    data: {
      campaign: summarizeCampaign(updatedBatches)!,
      batchSent,
      batchFailed,
      batchSkipped,
      batchNeedsReview,
    },
  };
}

/**
 * Create a THANKS mail campaign (chunked into batches of up to 50) and dispatch batch #1.
 * Creates one private GALLERY access link in memory only — raw URLs are never persisted in Atlas.
 */
export async function sendThanksCampaign(
  account: TeamAccount,
  rawInput: unknown,
  origin: string,
  options?: { senderOverride?: ThanksMailSenderFn },
): Promise<ThanksServiceResult<ThanksDispatchResult>> {
  const scope = await resolveScope(account);
  if (!scope.ok) return scope;

  const exp = expiryMeta(scope.wedding.galleryEndAt ?? undefined);
  if (exp.isExpired) {
    return {
      ok: false,
      status: 410,
      code: 'GALLERY_EXPIRED',
      message: 'This wedding photo gallery has expired.',
    };
  }

  if (!options?.senderOverride && !invitationSender(account)) {
    return {
      ok: false,
      status: 409,
      code: 'MAIL_UNAVAILABLE',
      message: 'Check the email sender configuration before sending.',
    };
  }

  const parsed = parseThanksSend(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.error,
    };
  }

  const uniqueIds = [...new Set(parsed.data.householdIds)];
  const expectedDigest = buildSelectionDigest({
    weddingId: scope.weddingId,
    householdIds: uniqueIds,
    subject: parsed.data.subject,
    message: parsed.data.message,
    expiresAt: parsed.data.expiresAt,
    allowUpload: parsed.data.allowUpload,
  });
  if (expectedDigest !== parsed.data.selectionDigest) {
    return {
      ok: false,
      status: 409,
      code: 'PREVIEW_CHANGED',
      message: 'Campaign details changed. Please preview again before sending.',
    };
  }

  // Concurrent double-submit guard: if campaign already queued, return its summary without creating a second link.
  const existing = await findCampaignBatches(scope.weddingId, parsed.data.campaignId);
  if (existing.length > 0) {
    return {
      ok: true,
      data: {
        campaign: summarizeCampaign(existing)!,
        batchSent: 0,
        batchFailed: 0,
        batchSkipped: 0,
        batchNeedsReview: 0,
      },
    };
  }

  const [households, albumsRes] = await Promise.all([
    findHouseholds(scope.weddingId),
    listAlbums({ scope: 'TEAM', account }),
  ]);
  const byId = new Map(households.map((h) => [h.id, h]));
  const recipients = uniqueIds
    .map((id) => byId.get(id))
    .filter((h): h is NonNullable<typeof h> =>
      Boolean(h && h.email && isValidEmail(h.email.trim())),
    )
    .map((h) => ({ householdId: h.id, inviteVersion: h.inviteVersion ?? 1 }));

  if (!recipients.length) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'No eligible families with valid email addresses were selected.',
    };
  }

  const linkRes = await createGalleryLink(
    account,
    { expiresAt: parsed.data.expiresAt, allowUpload: parsed.data.allowUpload },
    origin,
  );
  if (!linkRes.ok) return linkRes;

  const provider = invitationSender(account)?.provider ?? 'resend';
  const batches = await queueCampaignBatches({
    weddingId: scope.weddingId,
    campaignId: parsed.data.campaignId,
    provider,
    purpose: 'THANKS',
    recipients,
    selectionDigest: parsed.data.selectionDigest,
  });

  if (batches.length === 0) {
    return {
      ok: false,
      status: 503,
      code: 'QUEUE_FAILED',
      message: 'Could not queue thank-you email batches.',
    };
  }

  const albums = albumsRes.ok ? albumsRes.data.albums : [];
  const approvedAlbums = albums.filter((a) => a.approvedCount > 0);
  const firstResult = await runThanksBatch({
    account,
    weddingId: scope.weddingId,
    campaignId: parsed.data.campaignId,
    sequence: 1,
    subject: parsed.data.subject,
    message: parsed.data.message,
    galleryUrl: linkRes.data.url,
    galleryEndAt: exp.galleryEndAt,
    albumNames: (approvedAlbums.length ? approvedAlbums : albums).map((a) => a.name),
    approvedPhotoCount: albums.reduce((sum, a) => sum + a.approvedCount, 0),
    ...(options?.senderOverride && { senderOverride: options.senderOverride }),
  });
  if (!firstResult.ok) return firstResult;

  return {
    ok: true,
    data: {
      ...firstResult.data,
      galleryUrl: linkRes.data.url,
      galleryExpiresAt: linkRes.data.link.expiresAt,
    },
  };
}

/**
 * Resume the next PENDING batch (up to 50 recipients) of an existing THANKS campaign.
 */
export async function sendNextThanksBatch(
  account: TeamAccount,
  campaignId: string,
  input: { subject: string; message: string; galleryUrl: string },
  options?: { senderOverride?: ThanksMailSenderFn },
): Promise<ThanksServiceResult<ThanksDispatchResult>> {
  const scope = await resolveScope(account);
  if (!scope.ok) return scope;

  if (!validThanksCampaignId(campaignId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid campaign ID.' };
  }
  const batches = await findCampaignBatches(scope.weddingId, campaignId);
  const next = batches.find((b) => b.purpose === 'THANKS' && b.state === 'PENDING');
  if (!next) {
    const summary = summarizeCampaign(batches);
    if (!summary) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Campaign not found.' };
    }
    return {
      ok: true,
      data: {
        campaign: summary,
        batchSent: 0,
        batchFailed: 0,
        batchSkipped: 0,
        batchNeedsReview: 0,
      },
    };
  }

  const albumsRes = await listAlbums({ scope: 'TEAM', account });
  const albums = albumsRes.ok ? albumsRes.data.albums : [];
  const approvedAlbums = albums.filter((a) => a.approvedCount > 0);
  const exp = expiryMeta(scope.wedding.galleryEndAt ?? undefined);

  return runThanksBatch({
    account,
    weddingId: scope.weddingId,
    campaignId,
    sequence: next.sequence,
    subject: input.subject,
    message: input.message,
    galleryUrl: input.galleryUrl,
    galleryEndAt: exp.galleryEndAt,
    albumNames: (approvedAlbums.length ? approvedAlbums : albums).map((a) => a.name),
    approvedPhotoCount: albums.reduce((sum, a) => sum + a.approvedCount, 0),
    ...(options?.senderOverride && { senderOverride: options.senderOverride }),
  });
}

/**
 * Create a retry campaign containing only Failed recipients from an earlier THANKS campaign.
 * Skips Needs review recipients so uncertain deliveries are reconciled before resending.
 */
export async function retryFailedThanks(
  account: TeamAccount,
  sourceCampaignId: string,
  origin: string,
  input: {
    subject: string;
    message: string;
    expiresAt: string;
    galleryUrl?: string;
    allowUpload?: boolean;
  },
  options?: { senderOverride?: ThanksMailSenderFn },
): Promise<ThanksServiceResult<ThanksDispatchResult>> {
  const scope = await resolveScope(account);
  if (!scope.ok) return scope;

  if (!validThanksCampaignId(sourceCampaignId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid campaign ID.' };
  }
  const source = await findCampaignBatches(scope.weddingId, sourceCampaignId);
  if (!source.length || source[0]?.purpose !== 'THANKS') {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Campaign not found.' };
  }

  const failedIds = new Set<string>();
  const sentIds = new Set<string>();
  for (const batch of source) {
    for (const row of batch.recipients) {
      const hid = row.householdId.toString();
      if (row.status === 'Sent') sentIds.add(hid);
      if (row.status === 'Failed') failedIds.add(hid);
    }
  }
  for (const id of sentIds) failedIds.delete(id);

  const households = await findHouseholds(scope.weddingId);
  const byId = new Map(households.map((h) => [h.id, h]));
  const recipients = [...failedIds]
    .map((id) => byId.get(id))
    .filter((h): h is NonNullable<typeof h> =>
      Boolean(h && h.email && isValidEmail(h.email.trim())),
    )
    .map((h) => ({ householdId: h.id, inviteVersion: h.inviteVersion ?? 1 }));

  if (!recipients.length) {
    return {
      ok: false,
      status: 400,
      code: 'NOTHING_TO_RETRY',
      message: 'No failed eligible recipients remain to retry.',
    };
  }

  const allowUpload = input.allowUpload === true;
  let galleryUrl = input.galleryUrl?.trim() || '';
  let galleryExpiresAt: string | undefined;
  if (!galleryUrl) {
    const linkRes = await createGalleryLink(
      account,
      { expiresAt: input.expiresAt, allowUpload },
      origin,
    );
    if (!linkRes.ok) return linkRes;
    galleryUrl = linkRes.data.url;
    galleryExpiresAt = linkRes.data.link.expiresAt;
  }

  const retryCampaignId = new Types.ObjectId().toString();
  const provider = invitationSender(account)?.provider ?? 'resend';
  const selectionDigest = buildSelectionDigest({
    weddingId: scope.weddingId,
    householdIds: recipients.map((r) => r.householdId),
    subject: input.subject,
    message: input.message,
    expiresAt: input.expiresAt,
    allowUpload,
  });

  await queueCampaignBatches({
    weddingId: scope.weddingId,
    campaignId: retryCampaignId,
    provider,
    purpose: 'THANKS',
    recipients,
    selectionDigest,
    retryOfCampaignId: sourceCampaignId,
  });

  const albumsRes = await listAlbums({ scope: 'TEAM', account });
  const albums = albumsRes.ok ? albumsRes.data.albums : [];
  const approvedAlbums = albums.filter((a) => a.approvedCount > 0);
  const exp = expiryMeta(scope.wedding.galleryEndAt ?? undefined);

  const result = await runThanksBatch({
    account,
    weddingId: scope.weddingId,
    campaignId: retryCampaignId,
    sequence: 1,
    subject: input.subject,
    message: input.message,
    galleryUrl,
    galleryEndAt: exp.galleryEndAt,
    albumNames: (approvedAlbums.length ? approvedAlbums : albums).map((a) => a.name),
    approvedPhotoCount: albums.reduce((sum, a) => sum + a.approvedCount, 0),
    ...(options?.senderOverride && { senderOverride: options.senderOverride }),
  });
  if (!result.ok) return result;
  return {
    ok: true,
    data: {
      ...result.data,
      galleryUrl,
      ...(galleryExpiresAt && { galleryExpiresAt }),
    },
  };
}

export async function listThanksRecipients(
  account: TeamAccount,
  campaignId: string,
): Promise<ThanksServiceResult<{ items: ThanksRecipientRow[] }>> {
  const scope = await resolveScope(account);
  if (!scope.ok) return scope;

  if (!validThanksCampaignId(campaignId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid campaign ID.' };
  }
  const [batches, households] = await Promise.all([
    findCampaignBatches(scope.weddingId, campaignId),
    findHouseholds(scope.weddingId),
  ]);
  if (!batches.length || batches[0]?.purpose !== 'THANKS') {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Campaign not found.' };
  }
  const byId = new Map(households.map((h) => [h.id, h]));
  const nowMs = Date.now();
  const items: ThanksRecipientRow[] = [];

  for (const batch of batches) {
    for (const row of batch.recipients) {
      const hid = row.householdId.toString();
      const h = byId.get(hid);
      items.push({
        householdId: hid,
        name: h?.contactName ?? 'Removed household',
        ...(h?.email && { email: h.email }),
        sequence: batch.sequence,
        status: effectiveRecipientStatus(batch, row.status, nowMs),
        ...(row.sentAt && { sentAt: row.sentAt.toISOString() }),
        ...(row.errorReason && { errorReason: row.errorReason }),
      });
    }
  }
  return { ok: true, data: { items: items.slice(0, MAX_BATCH_SIZE * 20) } };
}
