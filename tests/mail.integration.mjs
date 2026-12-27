import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { connectMongoDB } from '../src/server/mongodb.ts';
import './register-hooks.mjs';

const { saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { resolveSession, startSession } = await import('../src/server/auth/session.ts');
const { createHousehold, exchangeGuestLink } =
  await import('../src/modules/households/household.service.ts');
const { previewInvitations } = await import('../src/modules/mail/preview.service.ts');
const { confirmInvitation, sendNext, invitationHistory } =
  await import('../src/modules/mail/mail.service.ts');

test('isolated single sends, concurrency, stale data, rejection and uncertain results', async (t) => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  process.env.INVITATION_PROVIDER = 'resend';
  process.env.RESEND_API_KEY = 'mock';
  process.env.RESEND_FROM = 'test@example.invalid';
  const calls = [];
  let response = 200;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls.push({ url, opts });
    if (url === 'https://oauth2.googleapis.com/token')
      return Response.json(response === 401 ? {} : { access_token: 'mock-token' }, {
        status: response === 401 ? 401 : 200,
      });
    if (!response) throw new Error('timeout');
    return Response.json({ id: 'mock-id' }, { status: response });
  });
  const db = await connectMongoDB();
  const ids = [new Types.ObjectId(), new Types.ObjectId()];
  const accounts = [];
  try {
    for (const userId of ids) {
      await db.collection('users').insertOne({
        _id: userId,
        emailKey: randomUUID() + '@example.invalid',
        fullName: 'Test Owner',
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
          selection: { functions: ['Mehendi', 'Reception'], checklist: false },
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
    const event = await db.collection('events').findOne({ weddingId, name: 'Mehendi' });
    async function review(name) {
      const result = await createHousehold(a, {
        contactName: name,
        email: name + '@example.invalid',
        cardStyle: 'NAMED',
        eventIds: [String(event._id)],
      });
      assert.ok(result.ok);
      const selection = { purpose: 'INVITATION', householdIds: [result.data.household.id] };
      const preview = await previewInvitations(a, selection);
      return { ...selection, campaignId: preview.data.campaignId };
    }
    const first = await review('First');
    const next = (data, account = a) =>
      sendNext(account, data.campaignId, { sequence: 1 }, 'http://localhost:3000');
    assert.equal((await confirmInvitation(b, first)).ok, false);
    assert.equal((await confirmInvitation(a, { ...first, to: 'bad@example.invalid' })).status, 400);
    const queued = await Promise.all([confirmInvitation(a, first), confirmInvitation(a, first)]);
    assert.ok(queued.every((r) => r.data.status === 'Pending'));
    assert.equal((await next(first, b)).status, 404);
    assert.equal(calls.length, 0);
    await Promise.all([next(first), next(first)]);
    assert.equal((await next(first)).data.sent, 1);
    assert.equal((await confirmInvitation(a, first)).data.sent, 1);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://api.resend.com/emails');
    assert.ok(calls[0].opts.headers['Idempotency-Key']);
    const mail = JSON.parse(calls[0].opts.body);
    assert.deepEqual(mail.to, ['first@example.invalid']);
    assert.match(mail.html, /Dear First,/);
    assert.match(mail.html, /Mehendi/);
    assert.doesNotMatch(mail.html, /Reception/);
    const token = mail.text.split('#token=')[1];
    assert.ok((await exchangeGuestLink({ token }, randomUUID())).ok);
    const batch = await db.collection('mailBatches').findOne({ weddingId });
    assert.equal(batch.recipients[0].providerId, 'mock-id');
    assert.ok(!JSON.stringify(batch).includes(token));
    assert.ok((await invitationHistory(a))[first.householdIds[0]].sentAt);
    assert.deepEqual(await invitationHistory(b), {});
    const stale = await review('Changed');
    assert.equal(
      (await confirmInvitation(a, { ...stale, campaignId: first.campaignId })).status,
      409,
    );
    await confirmInvitation(a, stale);
    await db
      .collection('households')
      .updateOne(
        { weddingId, _id: new Types.ObjectId(stale.householdIds[0]) },
        { $set: { email: 'new@example.invalid' } },
      );
    assert.equal((await next(stale)).data.skipped, 1);
    assert.equal(calls.length, 1);
    for (const [name, code, status] of [
      ['Rejected', 403, 'Failed'],
      ['Uncertain', 0, 'Needs review'],
    ]) {
      response = code;
      const data = await review(name);
      await confirmInvitation(a, data);
      assert.equal((await next(data)).data.status, status);
      assert.equal((await next(data)).data.status, status);
    }
    assert.equal(calls.length, 3);
    const rejected = JSON.parse(calls[1].opts.body).text.split('#token=')[1];
    assert.equal((await exchangeGuestLink({ token: rejected }, randomUUID())).ok, false);
    Object.assign(process.env, {
      INVITATION_PROVIDER: 'gmail',
      GMAIL_CLIENT_ID: 'mock',
      GMAIL_CLIENT_SECRET: 'mock',
      GMAIL_REFRESH_TOKEN: 'mock',
      GMAIL_SENDER: a.user.email,
    });
    const gmail = await review('Gmail');
    const other = { ...a, user: b.user };
    assert.equal((await confirmInvitation(other, gmail)).code, 'MAIL_UNAVAILABLE');
    assert.equal((await confirmInvitation(a, gmail)).data.provider, 'gmail');
    process.env.INVITATION_PROVIDER = 'resend';
    assert.equal((await next(gmail)).code, 'MAIL_UNAVAILABLE');
    process.env.INVITATION_PROVIDER = 'gmail';
    response = 401;
    assert.equal((await next(gmail)).code, 'MAIL_UNAVAILABLE');
    assert.equal(calls.length, 4);
    response = 200;
    await Promise.all([next(gmail), next(gmail)]);
    assert.equal((await next(gmail)).data.sent, 1);
    const sends = calls.filter(
      (call) => call.url === 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    );
    assert.equal(sends.length, 1);
    assert.equal(sends[0].opts.headers.Authorization, 'Bearer mock-token');
    const raw = Buffer.from(JSON.parse(sends[0].opts.body).raw, 'base64url').toString();
    assert.match(raw, /To: gmail@example.invalid/i);
    assert.match(raw, /multipart\/alternative/i);
    assert.match(raw, /Dear Gmail,/);
    assert.match(raw, /Mehendi/);
    assert.doesNotMatch(raw, /Reception/);
    const uncertain = await review('UncertainGmail');
    await confirmInvitation(a, uncertain);
    response = 0;
    assert.equal((await next(uncertain)).data.needsReview, true);
    const before = calls.length;
    assert.equal((await next(uncertain)).data.needsReview, true);
    assert.equal(calls.length, before);
    assert.equal(calls.filter((c) => c.url === 'https://api.resend.com/emails').length, 3);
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
