import 'server-only';
import { Types } from 'mongoose';
import { MailBatch } from '@/modules/mail/mail-batch.model';
import type { DeliveryStatus, MailPurpose } from '@/modules/mail/preview.types';
import { connectMongoDB } from '@/server/mongodb';

export const MAX_BATCH_SIZE = 50;

export async function findBatch(weddingId: string, campaignId: string, sequence = 1) {
  await connectMongoDB();
  return MailBatch.findOne({ weddingId, campaignId, sequence });
}

export async function findCampaignBatches(weddingId: string, campaignId: string) {
  await connectMongoDB();
  return MailBatch.find({ weddingId, campaignId }).sort({ sequence: 1 });
}

export async function weddingBatches(weddingId: string, purpose?: MailPurpose) {
  await connectMongoDB();
  return MailBatch.find({ weddingId, ...(purpose && { purpose }) }).sort({
    createdAt: -1,
    sequence: 1,
  });
}

export async function getSentInvitationEventsByHousehold(
  weddingId: string,
): Promise<Map<string, Set<string> | 'ALL'>> {
  await connectMongoDB();
  const docs = await MailBatch.find({
    weddingId,
    purpose: 'INVITATION',
    'recipients.status': 'Sent',
  })
    .select('eventIds recipients.householdId recipients.status')
    .lean();

  const sentMap = new Map<string, Set<string> | 'ALL'>();
  for (const doc of docs) {
    const batchEvents = doc.eventIds?.length ? doc.eventIds : null;
    for (const row of doc.recipients) {
      if (row.status !== 'Sent') continue;
      const householdId = row.householdId.toString();
      if (!batchEvents) {
        sentMap.set(householdId, 'ALL');
        continue;
      }
      const existing = sentMap.get(householdId);
      if (existing === 'ALL') continue;
      const set = existing ?? new Set<string>();
      for (const eventId of batchEvents) set.add(eventId);
      sentMap.set(householdId, set);
    }
  }
  return sentMap;
}

export async function queueCampaignBatches(params: {
  weddingId: string;
  campaignId: string;
  provider: 'resend' | 'gmail';
  purpose?: MailPurpose;
  recipients: { householdId: string; inviteVersion: number }[];
  selectionDigest: string;
  eventIds?: string[];
  retryOfCampaignId?: string;
}) {
  const db = await connectMongoDB();
  const purpose = params.purpose ?? 'INVITATION';
  const chunks: { householdId: string; inviteVersion: number }[][] = [];
  for (let i = 0; i < params.recipients.length; i += MAX_BATCH_SIZE) {
    chunks.push(params.recipients.slice(i, i + MAX_BATCH_SIZE));
  }
  const batchCount = chunks.length;

  try {
    await db.transaction(async (session) => {
      const docs = chunks.map((chunk, index) => {
        const sequence = index + 1;
        return {
          // Sequence 1 uses campaignId as Mongo's unique _id for concurrent confirmation safety.
          _id: sequence === 1 ? new Types.ObjectId(params.campaignId) : new Types.ObjectId(),
          campaignId: new Types.ObjectId(params.campaignId),
          sequence,
          batchCount,
          provider: params.provider,
          purpose,
          weddingId: new Types.ObjectId(params.weddingId),
          ...(sequence === 1 && { selectionDigest: params.selectionDigest }),
          ...(params.retryOfCampaignId && {
            retryOfCampaignId: new Types.ObjectId(params.retryOfCampaignId),
          }),
          ...(params.eventIds?.length && { eventIds: params.eventIds }),
          recipients: chunk.map((row) => ({
            householdId: new Types.ObjectId(row.householdId),
            inviteVersion: row.inviteVersion,
            status: 'Pending' as const,
          })),
        };
      });
      await MailBatch.insertMany(docs, { session, ordered: true });
    });
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 11000)) throw error;
  }
  return findCampaignBatches(params.weddingId, params.campaignId);
}

export async function claimBatch(
  weddingId: string,
  campaignId: string,
  sequence: number,
  leaseId: string,
  recipientCount: number,
) {
  await connectMongoDB();
  // Cap lease at 5 minutes so interrupted batches become reviewable promptly.
  const leaseMs = Math.min(5 * 60_000, Math.max(60_000, recipientCount * 15_000));
  return MailBatch.findOneAndUpdate(
    { weddingId, campaignId, sequence, state: 'PENDING' },
    {
      $set: {
        state: 'PROCESSING',
        leaseId,
        leaseUntil: new Date(Date.now() + leaseMs),
      },
    },
    { returnDocument: 'after' },
  );
}

export async function markRecipientSending(
  weddingId: string,
  campaignId: string,
  sequence: number,
  leaseId: string,
  index: number,
  sendKey: string,
) {
  const path = `recipients.${index}`;
  return MailBatch.findOneAndUpdate(
    {
      weddingId,
      campaignId,
      sequence,
      leaseId,
      state: 'PROCESSING',
      leaseUntil: { $gt: new Date() },
      [`${path}.status`]: 'Pending',
    },
    {
      $set: {
        [`${path}.status`]: 'Sending',
        [`${path}.sendKey`]: sendKey,
        ...(index === 0 && { firstSentAt: new Date(), sendKey }),
      },
      $inc: { attempts: 1 },
    },
    { returnDocument: 'after' },
  );
}

export async function recordRecipientOutcome(
  weddingId: string,
  campaignId: string,
  sequence: number,
  leaseId: string,
  index: number,
  result:
    | { status: 'Sent'; providerId: string }
    | { status: 'Skipped' | 'Failed' | 'Needs review'; errorReason?: string },
) {
  const path = `recipients.${index}`;
  return MailBatch.findOneAndUpdate(
    {
      weddingId,
      campaignId,
      sequence,
      leaseId,
      state: 'PROCESSING',
    },
    {
      $set: {
        [`${path}.status`]: result.status,
        ...(result.status === 'Sent' && {
          [`${path}.providerId`]: result.providerId,
          [`${path}.sentAt`]: new Date(),
        }),
        ...(result.status !== 'Sent' &&
          result.errorReason && {
            [`${path}.errorReason`]: result.errorReason.slice(0, 160),
          }),
      },
    },
    { returnDocument: 'after' },
  );
}

export async function finalizeBatch(
  weddingId: string,
  campaignId: string,
  sequence: number,
  leaseId: string,
  needsReview: boolean,
) {
  return MailBatch.findOneAndUpdate(
    { weddingId, campaignId, sequence, leaseId, state: 'PROCESSING' },
    {
      $set: {
        state: needsReview ? 'REVIEW' : 'COMPLETE',
        ...(!needsReview && { purgeAt: new Date(Date.now() + 90 * 86400000) }),
      },
      $unset: { leaseId: 1, leaseUntil: 1 },
    },
    { returnDocument: 'after' },
  );
}

export async function hasUnresolvedSendForAny(
  weddingId: string,
  householdIds: string[],
  excludeCampaignId: string,
) {
  if (!householdIds.length) return false;
  await connectMongoDB();
  return Boolean(
    await MailBatch.exists({
      weddingId,
      campaignId: { $ne: new Types.ObjectId(excludeCampaignId) },
      'recipients.householdId': { $in: householdIds.map((id) => new Types.ObjectId(id)) },
      'recipients.status': { $in: ['Sending', 'Needs review'] as DeliveryStatus[] },
      state: { $in: ['PROCESSING', 'REVIEW'] },
    }),
  );
}
