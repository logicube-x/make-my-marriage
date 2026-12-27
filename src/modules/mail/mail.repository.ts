import 'server-only';
import { MailBatch } from '@/modules/mail/mail-batch.model';
import { connectMongoDB } from '@/server/mongodb';

export async function findBatch(weddingId: string, campaignId: string) {
  await connectMongoDB();
  return MailBatch.findOne({ _id: campaignId, weddingId, sequence: 1, purpose: 'INVITATION' });
}
export async function weddingBatches(weddingId: string) {
  await connectMongoDB();
  return MailBatch.find({ weddingId, purpose: 'INVITATION' }).sort({ createdAt: -1 });
}
export async function queueBatch(
  weddingId: string,
  campaignId: string,
  householdId: string,
  inviteVersion: number,
  provider: 'resend' | 'gmail',
  eventIds?: string[],
) {
  // Sequence one uses the campaign ID as Mongo's unique key, including during concurrent inserts.
  try {
    return await MailBatch.create({
      _id: campaignId,
      campaignId,
      provider,
      weddingId,
      ...(eventIds && { eventIds }),
      recipients: [{ householdId, inviteVersion, status: 'Pending' }],
    });
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 11000)) throw error;
    return findBatch(weddingId, campaignId);
  }
}
export async function claimBatch(weddingId: string, campaignId: string, leaseId: string) {
  await connectMongoDB();
  return MailBatch.findOneAndUpdate(
    { _id: campaignId, weddingId, sequence: 1, purpose: 'INVITATION', state: 'PENDING' },
    {
      $set: {
        state: 'PROCESSING',
        'recipients.0.status': 'Sending',
        leaseId,
        leaseUntil: new Date(Date.now() + 60000),
      },
    },
    { returnDocument: 'after' },
  );
}
export async function recordAttempt(
  weddingId: string,
  campaignId: string,
  leaseId: string,
  sendKey: string,
) {
  return MailBatch.findOneAndUpdate(
    {
      _id: campaignId,
      weddingId,
      leaseId,
      state: 'PROCESSING',
      leaseUntil: { $gt: new Date() },
      attempts: 0,
    },
    { $set: { firstSentAt: new Date(), sendKey }, $inc: { attempts: 1 } },
  );
}
export async function finishBatch(
  weddingId: string,
  campaignId: string,
  leaseId: string,
  result:
    { status: 'Sent'; providerId: string } | { status: 'Skipped' | 'Failed' | 'Needs review' },
) {
  const review = result.status === 'Needs review';
  return MailBatch.findOneAndUpdate(
    { _id: campaignId, weddingId, leaseId, state: 'PROCESSING' },
    {
      $set: {
        state: review ? 'REVIEW' : 'COMPLETE',
        'recipients.0.status': result.status,
        ...(!review && { purgeAt: new Date(Date.now() + 90 * 86400000) }),
        ...(result.status === 'Sent' && {
          'recipients.0.providerId': result.providerId,
          'recipients.0.sentAt': new Date(),
        }),
      },
      $unset: { leaseId: 1, leaseUntil: 1 },
    },
    { returnDocument: 'after' },
  );
}

export async function hasUnresolvedSend(
  weddingId: string,
  householdId: string,
  campaignId: string,
) {
  return MailBatch.exists({
    weddingId,
    _id: { $ne: campaignId },
    purpose: 'INVITATION',
    'recipients.householdId': householdId,
    state: { $in: ['PROCESSING', 'REVIEW'] },
  });
}
