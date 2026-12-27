import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { connectMongoDB } from '../src/server/mongodb.ts';
import './register-hooks.mjs';

const { saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { localTodayInZone } = await import('../src/modules/events/event-time.ts');
const { resolveSession, startSession } = await import('../src/server/auth/session.ts');
const { previewInvitations } = await import('../src/modules/mail/preview.service.ts');
const {
  confirmInvitation,
  getCampaign,
  getCampaignRecipients,
  invitationHistory,
  retryFailedCampaign,
  sendNext,
} = await import('../src/modules/mail/mail.service.ts');

test('I5 reminders skip answered/unsent families, recheck live replies, and enforce ADMIN-only live-day updates', async (t) => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  process.env.INVITATION_PROVIDER = 'resend';
  process.env.RESEND_API_KEY = 'mock';
  process.env.RESEND_FROM = 'test@example.invalid';

  const sentEmails = [];
  let failNextEmail = false;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, 'https://api.resend.com/emails');
    const body = JSON.parse(opts.body);
    if (failNextEmail) {
      failNextEmail = false;
      return Response.json({ error: 'rejected' }, { status: 403 });
    }
    sentEmails.push({ to: body.to[0], subject: body.subject, html: body.html, text: body.text });
    return Response.json({ id: 'mock-' + sentEmails.length }, { status: 200 });
  });

  const db = await connectMongoDB();
  const userIds = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
  const createdWeddingIds = [];

  try {
    // User 0 = Wedding A ADMIN, User 1 = Wedding B ADMIN
    const admins = [];
    for (const userId of userIds.slice(0, 2)) {
      await db.collection('users').insertOne({
        _id: userId,
        emailKey: `i5-${randomUUID()}@example.invalid`,
        fullName: 'I5 Admin',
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
          creator: 'RELATIVE',
          tradition: 'Hindu',
          selection: { functions: ['Mehendi', 'Reception'], checklist: false },
          details: {
            bride: 'Asha',
            groom: 'Dev',
            date: '2092-02-29',
            undecided: false,
            timeZone: 'Asia/Kolkata',
          },
        },
        null,
      );
      const session = await resolveSession(setup.rotation.value);
      admins.push(session);
      createdWeddingIds.push(new Types.ObjectId(session.membership.weddingId));
    }

    const [adminA, adminB] = admins;
    assert.equal(adminA.membership.role, 'ADMIN');
    assert.equal(adminB.membership.role, 'ADMIN');
    const weddingA = createdWeddingIds[0];

    // User 2 = Wedding A ORGANISER
    await db.collection('users').insertOne({
      _id: userIds[2],
      emailKey: `i5-org-${randomUUID()}@example.invalid`,
      fullName: 'I5 Organiser',
      sessionVersion: 0,
      verifiedAt: new Date(),
    });
    await db.collection('memberships').insertOne({
      userId: userIds[2],
      weddingId: weddingA,
      role: 'ORGANISER',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const orgToken = await startSession({
      userId: String(userIds[2]),
      sessionVersion: 0,
      localOnly: false,
    });
    const organiserA = await resolveSession(orgToken);

    const mehendi = await db.collection('events').findOne({ weddingId: weddingA, name: 'Mehendi' });
    const reception = await db
      .collection('events')
      .findOne({ weddingId: weddingA, name: 'Reception' });

    // Set future date/time on Reception and insert a live-day IN_PROGRESS event.
    await db.collection('events').updateOne(
      { _id: reception._id },
      {
        $set: {
          localDate: '2092-02-29',
          localTime: '19:30',
          venue: { name: 'Grand Lawn' },
        },
      },
    );
    const liveEventId = new Types.ObjectId();
    await db.collection('events').insertOne({
      _id: liveEventId,
      weddingId: weddingA,
      name: 'Live Ceremony',
      localDate: localTodayInZone('Asia/Kolkata'),
      localTime: '18:00',
      status: 'IN_PROGRESS',
      rev: 0,
      removedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const hh = {
      mansuri: new Types.ObjectId(),
      shah: new Types.ObjectId(),
      patel: new Types.ObjectId(),
      unsent: new Types.ObjectId(),
      failed: new Types.ObjectId(),
      kumar: new Types.ObjectId(),
      rao: new Types.ObjectId(),
      liveFam: new Types.ObjectId(),
    };
    const now = new Date();
    await db.collection('households').insertMany([
      {
        _id: hh.mansuri,
        weddingId: weddingA,
        contactName: 'Mansuri',
        nameKey: 'mansuri',
        email: 'mansuri@example.invalid',
        cardStyle: 'NAMED',
        inviteVersion: 1,
        rev: 0,
        replies: [
          { eventId: mehendi._id, answer: 'NO', rev: 1 },
          { eventId: reception._id, answer: 'YES', rev: 1 },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: hh.shah,
        weddingId: weddingA,
        contactName: 'Shah',
        nameKey: 'shah',
        email: 'shah@example.invalid',
        cardStyle: 'NAMED',
        inviteVersion: 1,
        rev: 0,
        replies: [
          { eventId: mehendi._id, answer: 'YES', rev: 1 },
          { eventId: reception._id, answer: 'PENDING', rev: 0 },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: hh.patel,
        weddingId: weddingA,
        contactName: 'Patel',
        nameKey: 'patel',
        email: 'patel@example.invalid',
        cardStyle: 'NAMED',
        inviteVersion: 1,
        rev: 0,
        replies: [{ eventId: reception._id, answer: 'YES', rev: 1 }],
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: hh.unsent,
        weddingId: weddingA,
        contactName: 'Unsent',
        nameKey: 'unsent',
        email: 'unsent@example.invalid',
        cardStyle: 'GENERAL',
        inviteVersion: 1,
        rev: 0,
        replies: [{ eventId: reception._id, answer: 'PENDING', rev: 0 }],
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: hh.failed,
        weddingId: weddingA,
        contactName: 'Failed',
        nameKey: 'failed',
        email: 'failed@example.invalid',
        cardStyle: 'GENERAL',
        inviteVersion: 1,
        rev: 0,
        replies: [{ eventId: reception._id, answer: 'PENDING', rev: 0 }],
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: hh.kumar,
        weddingId: weddingA,
        contactName: 'Kumar',
        nameKey: 'kumar',
        email: 'kumar@example.invalid',
        cardStyle: 'NAMED',
        inviteVersion: 1,
        rev: 0,
        replies: [{ eventId: reception._id, answer: 'PENDING', rev: 0 }],
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: hh.rao,
        weddingId: weddingA,
        contactName: 'Rao',
        nameKey: 'rao',
        email: 'rao@example.invalid',
        cardStyle: 'NAMED',
        inviteVersion: 1,
        rev: 0,
        replies: [
          { eventId: mehendi._id, answer: 'PENDING', rev: 0 },
          { eventId: reception._id, answer: 'PENDING', rev: 0 },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: hh.liveFam,
        weddingId: weddingA,
        contactName: 'Live Family',
        nameKey: 'live family',
        email: 'livefam@example.invalid',
        cardStyle: 'NAMED',
        inviteVersion: 1,
        rev: 0,
        replies: [{ eventId: liveEventId, answer: 'YES', rev: 1 }],
        createdAt: now,
        updatedAt: now,
      },
    ]);

    // Seed prior INVITATION batch: mansuri, shah, patel, kumar, rao are Sent; failed is Failed; unsent never sent.
    const priorCampaignId = new Types.ObjectId();
    await db.collection('mailBatches').insertOne({
      _id: priorCampaignId,
      campaignId: priorCampaignId,
      weddingId: weddingA,
      provider: 'resend',
      purpose: 'INVITATION',
      sequence: 1,
      batchCount: 1,
      state: 'COMPLETE',
      recipients: [
        { householdId: hh.mansuri, inviteVersion: 1, status: 'Sent', sentAt: now },
        { householdId: hh.shah, inviteVersion: 1, status: 'Sent', sentAt: now },
        { householdId: hh.patel, inviteVersion: 1, status: 'Sent', sentAt: now },
        { householdId: hh.kumar, inviteVersion: 1, status: 'Sent', sentAt: now },
        { householdId: hh.rao, inviteVersion: 1, status: 'Sent', sentAt: now },
        { householdId: hh.failed, inviteVersion: 1, status: 'Failed', errorReason: 'Rejected' },
      ],
      createdAt: now,
      updatedAt: now,
    });

    // 1. PRD I5 reminder eligibility check: only Shah qualifies among [mansuri, shah, patel, unsent, failed].
    const remSelection = [hh.mansuri, hh.shah, hh.patel, hh.unsent, hh.failed].map(String);
    const remPrev = await previewInvitations(adminA, {
      purpose: 'REMINDER',
      householdIds: remSelection,
    });
    assert.ok(remPrev.ok);
    assert.equal(remPrev.data.eligibleCount, 1);
    assert.equal(remPrev.data.recipients[0].id, String(hh.shah));
    assert.deepEqual(
      remPrev.data.recipients[0].functions.map((f) => f.name),
      ['Reception'],
    );
    const excludedByName = Object.fromEntries(remPrev.data.excluded.map((e) => [e.name, e.reason]));
    assert.equal(excludedByName.Mansuri, 'Already responded');
    assert.equal(excludedByName.Patel, 'Already responded');
    assert.equal(excludedByName.Unsent, 'Invitation not sent yet');
    assert.equal(excludedByName.Failed, 'Invitation not sent yet');

    const remQueued = await confirmInvitation(adminA, {
      purpose: 'REMINDER',
      campaignId: remPrev.data.campaignId,
      householdIds: remSelection,
    });
    assert.ok(remQueued.ok);
    assert.equal(remQueued.data.purpose, 'REMINDER');
    assert.equal(remQueued.data.total, 1);

    const remSent = await sendNext(
      adminA,
      remPrev.data.campaignId,
      { sequence: 1 },
      'http://localhost:3000',
    );
    assert.ok(remSent.ok);
    assert.equal(remSent.data.sent, 1);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].to, 'shah@example.invalid');
    assert.match(sentEmails[0].html, /RSVP REMINDER/);
    assert.match(sentEmails[0].html, /Reception/);
    assert.doesNotMatch(sentEmails[0].html, /Mehendi/);

    // Cross-wedding isolation on reminder campaign.
    const crossRead = await getCampaign(adminB, remPrev.data.campaignId);
    assert.equal(crossRead.ok, false);
    assert.equal(crossRead.status, 404);

    // 2. Live reply recheck immediately before dispatch:
    // Kumar answers YES (entirely skipped), Rao answers Mehendi NO (sent Reception only).
    const liveRemIds = [String(hh.kumar), String(hh.rao)];
    const liveRemPrev = await previewInvitations(adminA, {
      purpose: 'REMINDER',
      householdIds: liveRemIds,
    });
    assert.ok(liveRemPrev.ok && liveRemPrev.data.eligibleCount === 2);
    const liveRemQueued = await confirmInvitation(adminA, {
      purpose: 'REMINDER',
      campaignId: liveRemPrev.data.campaignId,
      householdIds: liveRemIds,
    });
    assert.ok(liveRemQueued.ok);

    await db
      .collection('households')
      .updateOne(
        { _id: hh.kumar, 'replies.eventId': reception._id },
        { $set: { 'replies.$.answer': 'YES', 'replies.$.rev': 1 } },
      );
    await db
      .collection('households')
      .updateOne(
        { _id: hh.rao, 'replies.eventId': mehendi._id },
        { $set: { 'replies.$.answer': 'NO', 'replies.$.rev': 1 } },
      );

    const liveRemSent = await sendNext(
      adminA,
      liveRemPrev.data.campaignId,
      { sequence: 1 },
      'http://localhost:3000',
    );
    assert.ok(liveRemSent.ok);
    assert.equal(liveRemSent.data.sent, 1);
    assert.equal(liveRemSent.data.skipped, 1);
    assert.equal(sentEmails.length, 2);
    assert.equal(sentEmails[1].to, 'rao@example.invalid');
    assert.match(sentEmails[1].html, /Reception/);
    assert.doesNotMatch(sentEmails[1].html, /Mehendi/);

    const skippedPage = await getCampaignRecipients(
      adminA,
      liveRemPrev.data.campaignId,
      new URLSearchParams({ status: 'Skipped' }),
    );
    assert.ok(skippedPage.ok);
    assert.equal(skippedPage.data.items[0].name, 'Kumar');
    assert.equal(skippedPage.data.items[0].errorReason, 'All invited functions answered');

    // Invitation history still reflects INVITATION statuses (Failed family stays Failed).
    const history = await invitationHistory(adminA);
    assert.equal(history[String(hh.failed)].status, 'Failed');
    assert.equal(history[String(hh.shah)].status, 'Sent');

    // 3. Future UPDATE requires eventIds, allows Organiser, preserves existing RSVPs.
    const missingEventUpdate = await previewInvitations(organiserA, {
      purpose: 'UPDATE',
      householdIds: [String(hh.mansuri)],
    });
    assert.equal(missingEventUpdate.ok, false);
    assert.equal(missingEventUpdate.status, 400);

    const updPrev = await previewInvitations(organiserA, {
      purpose: 'UPDATE',
      eventIds: [String(reception._id)],
      householdIds: [String(hh.mansuri)],
    });
    assert.ok(updPrev.ok);
    const updQueued = await confirmInvitation(organiserA, {
      purpose: 'UPDATE',
      eventIds: [String(reception._id)],
      campaignId: updPrev.data.campaignId,
      householdIds: [String(hh.mansuri)],
    });
    assert.ok(updQueued.ok);
    const updSent = await sendNext(
      organiserA,
      updPrev.data.campaignId,
      { sequence: 1 },
      'http://localhost:3000',
    );
    assert.ok(updSent.ok && updSent.data.sent === 1);
    assert.match(sentEmails[2].html, /SCHEDULE UPDATE/);
    assert.match(sentEmails[2].html, /Grand Lawn/);

    const mansuriAfter = await db.collection('households').findOne({ _id: hh.mansuri });
    const receptionReply = mansuriAfter.replies.find(
      (r) => String(r.eventId) === String(reception._id),
    );
    assert.equal(receptionReply.answer, 'YES');

    // 4. Live-day / IN_PROGRESS UPDATE enforces ADMIN-only on preview, confirm, dispatch, and retry.
    const orgLivePrev = await previewInvitations(organiserA, {
      purpose: 'UPDATE',
      eventIds: [String(liveEventId)],
      householdIds: [String(hh.liveFam)],
    });
    assert.equal(orgLivePrev.ok, false);
    assert.equal(orgLivePrev.status, 403);
    assert.equal(orgLivePrev.code, 'ADMIN_ONLY');

    const adminLivePrev = await previewInvitations(adminA, {
      purpose: 'UPDATE',
      eventIds: [String(liveEventId)],
      householdIds: [String(hh.liveFam)],
    });
    assert.ok(adminLivePrev.ok);

    const orgLiveConfirm = await confirmInvitation(organiserA, {
      purpose: 'UPDATE',
      eventIds: [String(liveEventId)],
      campaignId: adminLivePrev.data.campaignId,
      householdIds: [String(hh.liveFam)],
    });
    assert.equal(orgLiveConfirm.ok, false);
    assert.equal(orgLiveConfirm.status, 403);

    const adminLiveConfirm = await confirmInvitation(adminA, {
      purpose: 'UPDATE',
      eventIds: [String(liveEventId)],
      campaignId: adminLivePrev.data.campaignId,
      householdIds: [String(hh.liveFam)],
    });
    assert.ok(adminLiveConfirm.ok);

    const orgLiveDispatch = await sendNext(
      organiserA,
      adminLivePrev.data.campaignId,
      { sequence: 1 },
      'http://localhost:3000',
    );
    assert.equal(orgLiveDispatch.ok, false);
    assert.equal(orgLiveDispatch.status, 403);

    // Admin dispatches and hits a provider failure so we can test retry guard too.
    failNextEmail = true;
    const adminLiveDispatch = await sendNext(
      adminA,
      adminLivePrev.data.campaignId,
      { sequence: 1 },
      'http://localhost:3000',
    );
    assert.ok(adminLiveDispatch.ok);
    assert.equal(adminLiveDispatch.data.failed, 1);

    const retryId = new Types.ObjectId().toString();
    const orgRetry = await retryFailedCampaign(organiserA, adminLivePrev.data.campaignId, {
      campaignId: retryId,
    });
    assert.equal(orgRetry.ok, false);
    assert.equal(orgRetry.status, 403);

    const adminRetry = await retryFailedCampaign(adminA, adminLivePrev.data.campaignId, {
      campaignId: retryId,
    });
    assert.ok(adminRetry.ok);
    assert.equal(adminRetry.data.purpose, 'UPDATE');
  } finally {
    const grantIds = (
      await db
        .collection('accessGrants')
        .find({ weddingId: { $in: createdWeddingIds } })
        .project({ _id: 1 })
        .toArray()
    ).map((doc) => doc._id);
    if (grantIds.length) {
      await db.collection('sessions').deleteMany({ grantId: { $in: grantIds } });
      await db.collection('guestSessions').deleteMany({ grantId: { $in: grantIds } });
    }
    await Promise.all([
      db.collection('mailBatches').deleteMany({ weddingId: { $in: createdWeddingIds } }),
      db.collection('accessGrants').deleteMany({ weddingId: { $in: createdWeddingIds } }),
      db.collection('households').deleteMany({ weddingId: { $in: createdWeddingIds } }),
      db.collection('events').deleteMany({ weddingId: { $in: createdWeddingIds } }),
      db.collection('tasks').deleteMany({ weddingId: { $in: createdWeddingIds } }),
      db.collection('memberships').deleteMany({ weddingId: { $in: createdWeddingIds } }),
      db.collection('weddings').deleteMany({ _id: { $in: createdWeddingIds } }),
      db.collection('sessions').deleteMany({ userId: { $in: userIds } }),
      db.collection('users').deleteMany({ _id: { $in: userIds } }),
    ]);
    await db.close();
  }
});
