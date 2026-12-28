import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { connectMongoDB } from '../src/server/mongodb.ts';
import './register-hooks.mjs';

const { saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { resolveSession, startSession } = await import('../src/server/auth/session.ts');
const {
  getThanksOverview,
  listThanksRecipients,
  previewThanksCampaign,
  publishThankYouMessage,
  retryFailedThanks,
  sendNextThanksBatch,
  sendThanksCampaign,
} = await import('../src/modules/gallery/thanks.service.ts');

test('G4 thank-you note, preview dedup, 50-batch chunking, double-submit guard, failed retry, expiry & isolation', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  const db = await connectMongoDB();
  const userIds = [new Types.ObjectId(), new Types.ObjectId()];
  const weddingIds = [];

  try {
    const accounts = [];
    for (const userId of userIds) {
      await db.collection('users').insertOne({
        _id: userId,
        emailKey: `g4-${randomUUID()}@example.invalid`,
        fullName: 'G4 Admin',
        sessionVersion: 0,
        verifiedAt: new Date(),
      });
      const raw = await startSession({
        userId: String(userId),
        sessionVersion: 0,
        localOnly: false,
      });
      const setup = await saveSetup(
        await resolveSession(raw),
        {
          creator: 'BRIDE',
          tradition: 'Hindu',
          selection: { functions: ['Mehendi', 'Reception'], checklist: false },
          details: {
            bride: 'Diya',
            groom: 'Arjun',
            date: '2092-02-29',
            undecided: false,
            timeZone: 'Asia/Kolkata',
          },
        },
        null,
      );
      const session = await resolveSession(setup.rotation.value);
      accounts.push(session);
      weddingIds.push(new Types.ObjectId(session.membership.weddingId));
    }

    const [adminA, adminB] = accounts;
    const weddingA = weddingIds[0];

    // 1. Publish thank-you message persists on Wedding.site.published.thankYou.
    const pub = await publishThankYouMessage(adminA, {
      message: 'Thank you for making our wedding celebration so memorable!',
    });
    assert.equal(pub.ok, true);
    const savedWedding = await db.collection('weddings').findOne({ _id: weddingA });
    assert.equal(
      savedWedding.site.published.thankYou,
      'Thank you for making our wedding celebration so memorable!',
    );

    // 2. Seed 52 valid + 1 missing email + 1 invalid email household.
    const validIds = [];
    const docs = [];
    for (let i = 0; i < 52; i += 1) {
      const id = new Types.ObjectId();
      validIds.push(id.toString());
      docs.push({
        _id: id,
        weddingId: weddingA,
        contactName: `Family ${i + 1}`,
        nameKey: `family ${i + 1}`,
        email: `g4-family-${i + 1}@example.invalid`,
        rev: 0,
        inviteVersion: 1,
        cardStyle: 'NAMED',
        invitedEventIds: [],
        replies: [],
      });
    }
    const missingId = new Types.ObjectId();
    const invalidId = new Types.ObjectId();
    docs.push(
      {
        _id: missingId,
        weddingId: weddingA,
        contactName: 'No Email Family',
        nameKey: 'no email family',
        rev: 0,
        inviteVersion: 1,
        cardStyle: 'NAMED',
        invitedEventIds: [],
        replies: [],
      },
      {
        _id: invalidId,
        weddingId: weddingA,
        contactName: 'Bad Email Family',
        nameKey: 'bad email family',
        email: 'not-an-email',
        rev: 0,
        inviteVersion: 1,
        cardStyle: 'NAMED',
        invitedEventIds: [],
        replies: [],
      },
    );
    await db.collection('households').insertMany(docs);

    // 3. Preview deduplicates duplicate household IDs, flags invalid/missing, never creates link.
    const preview = await previewThanksCampaign(adminA, {
      householdIds: [...validIds, validIds[0], missingId.toString(), invalidId.toString()],
    });
    assert.equal(preview.ok, true);
    assert.equal(preview.data.eligibleCount, 52);
    assert.equal(preview.data.excluded.length, 2);
    assert.equal(await db.collection('accessGrants').countDocuments({ weddingId: weddingA }), 0);

    // 4. Send batch #1 (50 emails) with simulated sender; zero real emails sent.
    const sentPayloads = [];
    const fakeSender = async (payload) => {
      sentPayloads.push(payload);
      if (payload.to[0] === 'g4-family-52@example.invalid') {
        return { ok: false, retryable: false, reason: 'Simulated bounce' };
      }
      return { ok: true, id: `fake-${randomUUID()}` };
    };

    const sendRes = await sendThanksCampaign(
      adminA,
      {
        campaignId: preview.data.campaignId,
        selectionDigest: preview.data.selectionDigest,
        householdIds: preview.data.recipients.map((r) => r.id),
        subject: preview.data.subject,
        message: preview.data.message,
        expiresAt: preview.data.expiresAt,
      },
      'https://makemymarriag.me',
      { senderOverride: fakeSender },
    );
    assert.equal(sendRes.ok, true);
    assert.equal(sendRes.data.batchSent, 50);
    assert.equal(sendRes.data.campaign.batchCount, 2);
    assert.equal(sendRes.data.campaign.nextSequence, 2);
    assert.match(sendRes.data.galleryUrl, /^https:\/\/makemymarriag\.me\/gallery#token=/);
    assert.match(sentPayloads[0].text, /2092/);

    // Double-submit same campaignId creates zero duplicate emails or links.
    const dupRes = await sendThanksCampaign(
      adminA,
      {
        campaignId: preview.data.campaignId,
        selectionDigest: preview.data.selectionDigest,
        householdIds: preview.data.recipients.map((r) => r.id),
        subject: preview.data.subject,
        message: preview.data.message,
        expiresAt: preview.data.expiresAt,
      },
      'https://makemymarriag.me',
      { senderOverride: fakeSender },
    );
    assert.equal(dupRes.ok, true);
    assert.equal(dupRes.data.batchSent, 0);
    assert.equal(sentPayloads.length, 50);
    assert.equal(await db.collection('accessGrants').countDocuments({ weddingId: weddingA }), 1);

    // 5. Batch #2 sends remaining 2 (1 Sent + 1 Failed).
    const batch2 = await sendNextThanksBatch(
      adminA,
      preview.data.campaignId,
      {
        subject: preview.data.subject,
        message: preview.data.message,
        galleryUrl: sendRes.data.galleryUrl,
      },
      { senderOverride: fakeSender },
    );
    assert.equal(batch2.ok, true);
    assert.equal(batch2.data.batchSent, 1);
    assert.equal(batch2.data.batchFailed, 1);
    assert.equal(batch2.data.campaign.nextSequence, null);

    // 6. Retry failed sends ONLY the 1 failed recipient.
    const retrySent = [];
    const retryRes = await retryFailedThanks(
      adminA,
      preview.data.campaignId,
      'https://makemymarriag.me',
      {
        subject: preview.data.subject,
        message: preview.data.message,
        expiresAt: preview.data.expiresAt,
        galleryUrl: sendRes.data.galleryUrl,
      },
      {
        senderOverride: async (payload) => {
          retrySent.push(payload.to[0]);
          return { ok: true, id: `retry-${randomUUID()}` };
        },
      },
    );
    assert.equal(retryRes.ok, true);
    assert.deepEqual(retrySent, ['g4-family-52@example.invalid']);

    // 7. Cross-wedding isolation blocks wedding B from viewing wedding A campaign recipients.
    const cross = await listThanksRecipients(adminB, preview.data.campaignId);
    assert.equal(cross.ok, false);
    assert.equal(cross.status, 404);

    // Overview reflects published message & both campaigns.
    const overview = await getThanksOverview(adminA);
    assert.equal(overview.ok, true);
    assert.equal(overview.data.hasPublishedMessage, true);
    assert.equal(overview.data.eligibleCount, 52);
    assert.equal(overview.data.flaggedCount, 2);
    assert.equal(overview.data.campaigns.length, 2);

    // 8. Expired gallery blocks new previews & sends.
    await db
      .collection('weddings')
      .updateOne({ _id: weddingA }, { $set: { galleryEndAt: new Date(Date.now() - 86_400_000) } });
    const expiredPreview = await previewThanksCampaign(adminA, { householdIds: [validIds[0]] });
    assert.equal(expiredPreview.ok, false);
    assert.equal(expiredPreview.status, 410);
  } finally {
    await Promise.all([
      db.collection('mailBatches').deleteMany({ weddingId: { $in: weddingIds } }),
      db.collection('accessGrants').deleteMany({ weddingId: { $in: weddingIds } }),
      db.collection('households').deleteMany({ weddingId: { $in: weddingIds } }),
      db.collection('events').deleteMany({ weddingId: { $in: weddingIds } }),
      db.collection('tasks').deleteMany({ weddingId: { $in: weddingIds } }),
      db.collection('memberships').deleteMany({ weddingId: { $in: weddingIds } }),
      db.collection('weddings').deleteMany({ _id: { $in: weddingIds } }),
      db.collection('sessions').deleteMany({ userId: { $in: userIds } }),
      db.collection('users').deleteMany({ _id: { $in: userIds } }),
    ]);
    await db.client.close();
  }
});
