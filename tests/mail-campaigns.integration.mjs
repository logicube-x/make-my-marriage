import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { connectMongoDB } from '../src/server/mongodb.ts';
import './register-hooks.mjs';

const { saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { resolveSession, startSession } = await import('../src/server/auth/session.ts');
const { previewInvitations } = await import('../src/modules/mail/preview.service.ts');
const {
  confirmInvitation,
  getCampaign,
  getCampaignRecipients,
  listCampaigns,
  retryFailedCampaign,
  sendNext,
} = await import('../src/modules/mail/mail.service.ts');

test('resumable bulk campaigns chunk into batches of 50, prevent duplicates/skips, filter recipients, and retry failed only', async (t) => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  process.env.INVITATION_PROVIDER = 'resend';
  process.env.RESEND_API_KEY = 'mock';
  process.env.RESEND_FROM = 'test@example.invalid';

  const failEmails = new Set(['fam-03@example.invalid', 'fam-17@example.invalid']);
  const sentTo = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, 'https://api.resend.com/emails');
    const body = JSON.parse(opts.body);
    const to = body.to[0];
    if (failEmails.has(to)) {
      return Response.json({ error: 'rejected' }, { status: 403 });
    }
    sentTo.push(to);
    return Response.json({ id: 'mock-' + sentTo.length }, { status: 200 });
  });

  const db = await connectMongoDB();
  const ids = [new Types.ObjectId(), new Types.ObjectId()];
  const accounts = [];
  try {
    for (const userId of ids) {
      await db.collection('users').insertOne({
        _id: userId,
        emailKey: `bulk-${randomUUID()}@example.invalid`,
        fullName: 'Bulk QA',
        sessionVersion: 0,
        verifiedAt: new Date(),
      });
      const token = await startSession({
        userId: String(userId),
        sessionVersion: 0,
        localOnly: false,
      });
      const setup = await saveSetup(
        await resolveSession(token),
        {
          creator: 'BRIDE',
          tradition: 'Hindu',
          selection: { functions: ['Reception'], checklist: false },
          details: {
            bride: 'Riya',
            groom: 'Kabir',
            date: '2092-02-29',
            undecided: false,
            timeZone: 'Asia/Kolkata',
          },
        },
        null,
      );
      accounts.push(await resolveSession(setup.rotation.value));
    }

    const [a, b] = accounts;
    const weddingId = new Types.ObjectId(a.membership.weddingId);
    const event = await db.collection('events').findOne({ weddingId, name: 'Reception' });

    // Seed 53 households directly for speed (50 in batch 1, 3 in batch 2).
    const hhDocs = Array.from({ length: 53 }, (_, i) => {
      const padded = String(i + 1).padStart(2, '0');
      return {
        _id: new Types.ObjectId(),
        weddingId,
        contactName: `Family ${padded}`,
        nameKey: `family ${padded}`,
        email: `fam-${padded}@example.invalid`,
        cardStyle: 'NAMED',
        inviteVersion: 1,
        rev: 0,
        replies: [{ eventId: event._id, answer: 'PENDING', rev: 0 }],
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    });
    await db.collection('households').insertMany(hhDocs);
    const allIds = hhDocs.map((doc) => doc._id.toString());

    // Duplicate IDs deduplicate; reversed order produces the exact same campaignId.
    const prev1 = await previewInvitations(a, {
      purpose: 'INVITATION',
      householdIds: [...allIds, allIds[0], allIds[5]],
    });
    const prev2 = await previewInvitations(a, {
      purpose: 'INVITATION',
      householdIds: [...allIds].reverse(),
    });
    assert.ok(prev1.ok && prev2.ok);
    assert.equal(prev1.data.eligibleCount, 53);
    assert.equal(prev1.data.campaignId, prev2.data.campaignId);
    const campaignId = prev1.data.campaignId;

    // Queue campaign (transactional 2 batches: 50 + 3).
    const queued = await confirmInvitation(a, {
      purpose: 'INVITATION',
      campaignId,
      householdIds: [...allIds, allIds[0]],
    });
    assert.ok(queued.ok);
    assert.equal(queued.data.total, 53);
    assert.equal(queued.data.batchCount, 2);
    assert.equal(queued.data.pending, 53);
    assert.equal(queued.data.nextSequence, 1);

    // Replaying confirm returns existing progress without creating duplicate batches.
    const replay = await confirmInvitation(a, {
      purpose: 'INVITATION',
      campaignId,
      householdIds: allIds,
    });
    assert.ok(replay.ok);
    assert.equal(replay.data.total, 53);
    assert.equal(
      await db
        .collection('mailBatches')
        .countDocuments({ weddingId, campaignId: new Types.ObjectId(campaignId) }),
      2,
    );

    // Cross-wedding isolation.
    assert.equal((await getCampaign(b, campaignId)).status, 404);
    assert.equal(
      (await sendNext(b, campaignId, { sequence: 1 }, 'http://localhost:3000')).status,
      404,
    );

    // Cannot jump ahead to sequence 2 before sequence 1 completes.
    const jumpAttempt = await sendNext(a, campaignId, { sequence: 2 }, 'http://localhost:3000');
    assert.ok(jumpAttempt.ok);
    assert.equal(jumpAttempt.data.nextSequence, 1);
    assert.equal(sentTo.length, 0);

    // Concurrent calls to sequence 1 process batch 1 (50 families) exactly once.
    const [b1a, b1b] = await Promise.all([
      sendNext(a, campaignId, { sequence: 1 }, 'http://localhost:3000'),
      sendNext(a, campaignId, { sequence: 1 }, 'http://localhost:3000'),
    ]);
    assert.ok(b1a.ok && b1b.ok);
    const afterB1 = await getCampaign(a, campaignId);
    assert.ok(afterB1.ok);
    assert.equal(afterB1.data.sent, 48);
    assert.equal(afterB1.data.failed, 2);
    assert.equal(afterB1.data.pending, 3);
    assert.equal(afterB1.data.completedBatches, 1);
    assert.equal(afterB1.data.nextSequence, 2);
    assert.equal(sentTo.length, 48);

    // Remove the 53rd household (last in sorted batch 2) before resuming sequence 2 -> Skipped.
    await db.collection('households').deleteOne({ _id: hhDocs[52]._id, weddingId });

    const afterB2 = await sendNext(a, campaignId, { sequence: 2 }, 'http://localhost:3000');
    assert.ok(afterB2.ok);
    assert.equal(afterB2.data.sent, 50);
    assert.equal(afterB2.data.failed, 2);
    assert.equal(afterB2.data.skipped, 1);
    assert.equal(afterB2.data.pending, 0);
    assert.equal(afterB2.data.completedBatches, 2);
    assert.equal(afterB2.data.nextSequence, null);

    // listCampaigns returns the campaign cleanly.
    const list = await listCampaigns(a);
    assert.ok(list.ok);
    assert.equal(list.data.items.length, 1);
    assert.equal(list.data.items[0].sent, 50);

    // Recipient drill-down filtering & pagination.
    const failedPage = await getCampaignRecipients(
      a,
      campaignId,
      new URLSearchParams({ status: 'Failed' }),
    );
    assert.ok(failedPage.ok);
    assert.equal(failedPage.data.total, 2);
    assert.deepEqual(failedPage.data.items.map((r) => r.email).sort(), [
      'fam-03@example.invalid',
      'fam-17@example.invalid',
    ]);
    const paged = await getCampaignRecipients(
      a,
      campaignId,
      new URLSearchParams({ limit: '2', offset: '0' }),
    );
    assert.ok(paged.ok);
    assert.equal(paged.data.items.length, 2);
    assert.equal(paged.data.nextOffset, 2);

    // Retrying a Sent household is rejected with 409 RETRY_INVALID.
    const retryId = new Types.ObjectId().toString();
    assert.equal(
      (
        await retryFailedCampaign(a, campaignId, {
          campaignId: retryId,
          householdIds: [allIds[0]],
        })
      ).status,
      409,
    );

    // Clear simulated failure and retry ONLY the 2 failed families.
    failEmails.clear();
    const retryQueued = await retryFailedCampaign(a, campaignId, { campaignId: retryId });
    assert.ok(retryQueued.ok);
    assert.equal(retryQueued.data.total, 2);
    assert.equal(retryQueued.data.retryOfCampaignId, campaignId);

    // Idempotent retry replay returns the same retry campaign.
    const retryReplay = await retryFailedCampaign(a, campaignId, { campaignId: retryId });
    assert.ok(retryReplay.ok);
    assert.equal(retryReplay.data.campaignId, retryId);

    const retrySent = await sendNext(a, retryId, { sequence: 1 }, 'http://localhost:3000');
    assert.ok(retrySent.ok);
    assert.equal(retrySent.data.sent, 2);
    assert.equal(sentTo.length, 52);
  } finally {
    const members = await db
      .collection('memberships')
      .find({ userId: { $in: ids } })
      .toArray();
    for (const { weddingId } of members) {
      const grants = await db.collection('accessGrants').find({ weddingId }).toArray();
      await db.collection('sessions').deleteMany({ grantId: { $in: grants.map((g) => g._id) } });
      for (const key of [
        'mailBatches',
        'tasks',
        'events',
        'households',
        'accessGrants',
        'memberships',
      ])
        await db.collection(key).deleteMany({ weddingId });
      await db.collection('weddings').deleteOne({ _id: weddingId });
    }
    await db.collection('sessions').deleteMany({ userId: { $in: ids } });
    await db.collection('users').deleteMany({ _id: { $in: ids } });
    await db.close();
  }
});
