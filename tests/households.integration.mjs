import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { connectMongoDB } from '../src/server/mongodb.ts';

import './register-hooks.mjs';
const { saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { resolveSession, startSession, sessionName, csrfToken } =
  await import('../src/server/auth/session.ts');
const { guestCsrfToken, guestSessionName } = await import('../src/server/auth/guest-session.ts');

const origin = 'http://localhost:3000';

async function call(
  path,
  { method = 'GET', cookieName, cookie, csrf, body, headerOrigin = origin } = {},
) {
  const headers = {};
  if (cookie && cookieName) headers.cookie = `${cookieName}=${cookie}`;
  if (method !== 'GET') {
    headers.origin = headerOrigin;
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (csrf) headers['x-csrf-token'] = csrf;
  }
  const response = await fetch(origin + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
  const json = response.status === 204 ? null : await response.json();
  return { status: response.status, headers: response.headers, json };
}

function cookieValue(response, expectedName) {
  const setCookie = response.headers.get('set-cookie');
  assert.ok(setCookie && setCookie.startsWith(`${expectedName}=`));
  return setCookie.split(';')[0].split('=')[1];
}

test('households, private guest links, independent per-event RSVP, privacy, and link replacement', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  const db = await connectMongoDB();
  const users = db.collection('users');
  const members = db.collection('memberships');
  const weddings = db.collection('weddings');
  const events = db.collection('events');
  const households = db.collection('households');
  const grants = db.collection('accessGrants');
  const tasks = db.collection('tasks');
  const sessions = db.collection('sessions');

  const ids = Array.from({ length: 2 }, () => new Types.ObjectId());
  const run = randomUUID();
  const weddingIds = [];

  try {
    await users.insertMany(
      ids.map((_id, i) => ({
        _id,
        emailKey: `guests-${run}-${i}@example.invalid`,
        fullName: `Guests QA ${i}`,
        sessionVersion: 0,
        verifiedAt: new Date(),
      })),
    );

    const rawA0 = await startSession({
      userId: ids[0].toString(),
      localOnly: false,
      sessionVersion: 0,
    });
    const rawB0 = await startSession({
      userId: ids[1].toString(),
      localOnly: false,
      sessionVersion: 0,
    });
    const setupA = await saveSetup(
      await resolveSession(rawA0),
      {
        creator: 'BRIDE',
        tradition: null,
        details: {
          bride: 'Riya ' + run,
          groom: 'Kabir',
          date: '2092-02-29',
          undecided: false,
          timeZone: 'Asia/Kolkata',
        },
      },
      null,
    );
    const setupB = await saveSetup(
      await resolveSession(rawB0),
      {
        creator: 'GROOM',
        tradition: null,
        details: {
          bride: 'Other ' + run,
          groom: 'Wedding',
          date: '',
          undecided: true,
          timeZone: 'Asia/Kolkata',
        },
      },
      null,
    );
    assert.ok('saved' in setupA && setupA.rotation);
    assert.ok('saved' in setupB && setupB.rotation);

    const cookieA = setupA.rotation.value;
    const cookieB = setupB.rotation.value;
    const csrfA = csrfToken(cookieA);
    const csrfB = csrfToken(cookieB);
    const memberA = await members.findOne({ userId: ids[0] });
    const memberB = await members.findOne({ userId: ids[1] });
    assert.ok(memberA && memberB);
    weddingIds.push(memberA.weddingId, memberB.weddingId);

    const mehendiRes = await call('/api/v1/events', {
      method: 'POST',
      cookieName: sessionName,
      cookie: cookieA,
      csrf: csrfA,
      body: { name: 'Mehendi', localDate: '2092-02-28', localTime: '16:00' },
    });
    const receptionRes = await call('/api/v1/events', {
      method: 'POST',
      cookieName: sessionName,
      cookie: cookieA,
      csrf: csrfA,
      body: { name: 'Reception', localDate: '2092-02-29', localTime: '20:00' },
    });
    const eventBRes = await call('/api/v1/events', {
      method: 'POST',
      cookieName: sessionName,
      cookie: cookieB,
      csrf: csrfB,
      body: { name: 'Foreign Gala' },
    });
    assert.equal(mehendiRes.status, 201);
    assert.equal(receptionRes.status, 201);
    assert.equal(eventBRes.status, 201);
    const mehendiId = mehendiRes.json.data.event.id;
    const receptionId = receptionRes.json.data.event.id;
    const foreignEventId = eventBRes.json.data.event.id;

    // Cross-wedding event reference rejected.
    assert.equal(
      (
        await call('/api/v1/households', {
          method: 'POST',
          cookieName: sessionName,
          cookie: cookieA,
          csrf: csrfA,
          body: { contactName: 'Bad', cardStyle: 'GENERAL', eventIds: [foreignEventId] },
        })
      ).status,
      404,
    );

    // PRD scenario: Mansuri (Mehendi+Reception GENERAL), Shah (Reception NAMED), Patel (Reception GENERAL, no email).
    const mansuriRes = await call('/api/v1/households', {
      method: 'POST',
      cookieName: sessionName,
      cookie: cookieA,
      csrf: csrfA,
      body: {
        contactName: 'Mansuri family',
        email: 'mansuri@example.invalid',
        cardStyle: 'GENERAL',
        eventIds: [mehendiId, receptionId],
      },
    });
    const shahRes = await call('/api/v1/households', {
      method: 'POST',
      cookieName: sessionName,
      cookie: cookieA,
      csrf: csrfA,
      body: {
        contactName: 'Shah family',
        email: 'shah@example.invalid',
        cardStyle: 'NAMED',
        eventIds: [receptionId],
      },
    });
    const patelRes = await call('/api/v1/households', {
      method: 'POST',
      cookieName: sessionName,
      cookie: cookieA,
      csrf: csrfA,
      body: {
        contactName: 'Patel family',
        cardStyle: 'GENERAL',
        eventIds: [receptionId],
      },
    });
    assert.equal(mansuriRes.status, 201);
    assert.equal(shahRes.status, 201);
    assert.equal(patelRes.status, 201);
    const mansuriId = mansuriRes.json.data.household.id;
    const shahId = shahRes.json.data.household.id;
    const patelId = patelRes.json.data.household.id;

    // Cross-wedding household isolation.
    assert.equal(
      (
        await call(`/api/v1/households/${mansuriId}`, {
          cookieName: sessionName,
          cookie: cookieB,
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await call(`/api/v1/households/${mansuriId}/replace-link`, {
          method: 'POST',
          cookieName: sessionName,
          cookie: cookieB,
          csrf: csrfB,
          body: {},
        })
      ).status,
      404,
    );

    // Issue private links for Mansuri, Shah, and Patel.
    const mansuriLink1 = await call(`/api/v1/households/${mansuriId}/replace-link`, {
      method: 'POST',
      cookieName: sessionName,
      cookie: cookieA,
      csrf: csrfA,
      body: {},
    });
    const shahLink = await call(`/api/v1/households/${shahId}/replace-link`, {
      method: 'POST',
      cookieName: sessionName,
      cookie: cookieA,
      csrf: csrfA,
      body: {},
    });
    const patelLink = await call(`/api/v1/households/${patelId}/replace-link`, {
      method: 'POST',
      cookieName: sessionName,
      cookie: cookieA,
      csrf: csrfA,
      body: {},
    });
    assert.equal(mansuriLink1.status, 201);
    assert.equal(patelLink.status, 201); // Manual sharing does not require an email address.
    const mansuriToken1 = mansuriLink1.json.data.inviteUrl.split('#token=')[1];
    const shahToken = shahLink.json.data.inviteUrl.split('#token=')[1];
    const patelToken = patelLink.json.data.inviteUrl.split('#token=')[1];

    // Team cookie cannot open guest invitation.
    assert.equal(
      (
        await call('/api/v1/guest/invitation', {
          cookieName: sessionName,
          cookie: cookieA,
        })
      ).status,
      401,
    );

    // Exchange Mansuri token for guest cookie.
    const mansuriExchange1 = await call('/api/v1/guest/exchange', {
      method: 'POST',
      body: { token: mansuriToken1 },
    });
    assert.equal(mansuriExchange1.status, 200);
    const mansuriGuest1 = cookieValue(mansuriExchange1, guestSessionName);
    const mansuriCsrf1 = guestCsrfToken(mansuriGuest1);

    // Guest cookie cannot hit team APIs!
    assert.equal(
      (await call('/api/v1/events', { cookieName: guestSessionName, cookie: mansuriGuest1 }))
        .status,
      401,
    );
    assert.equal(
      (await call('/api/v1/households', { cookieName: guestSessionName, cookie: mansuriGuest1 }))
        .status,
      401,
    );

    // GENERAL card omits contactName and never exposes emails.
    const mansuriInvite = await call('/api/v1/guest/invitation', {
      cookieName: guestSessionName,
      cookie: mansuriGuest1,
    });
    assert.equal(mansuriInvite.status, 200);
    assert.equal(mansuriInvite.json.data.contactName, undefined);
    assert.ok(!JSON.stringify(mansuriInvite.json).includes('mansuri@example.invalid'));
    assert.ok(!JSON.stringify(mansuriInvite.json).includes('shah@example.invalid'));
    assert.equal(mansuriInvite.json.data.events.length, 2);

    // Mansuri replies: Mehendi NO, Reception YES.
    const mNo = await call(`/api/v1/guest/rsvp/${mehendiId}`, {
      method: 'PUT',
      cookieName: guestSessionName,
      cookie: mansuriGuest1,
      csrf: mansuriCsrf1,
      body: { answer: 'NO', rev: 0 },
    });
    const mYes = await call(`/api/v1/guest/rsvp/${receptionId}`, {
      method: 'PUT',
      cookieName: guestSessionName,
      cookie: mansuriGuest1,
      csrf: mansuriCsrf1,
      body: { answer: 'YES', rev: 0 },
    });
    assert.equal(mNo.status, 200);
    assert.equal(mYes.status, 200);
    assert.equal(mYes.json.data.rev, 1);

    // Identical replay returns 200 WITHOUT advancing rev or answeredAt.
    const mYesReplay = await call(`/api/v1/guest/rsvp/${receptionId}`, {
      method: 'PUT',
      cookieName: guestSessionName,
      cookie: mansuriGuest1,
      csrf: mansuriCsrf1,
      body: { answer: 'YES', rev: 1 },
    });
    assert.equal(mYesReplay.status, 200);
    assert.equal(mYesReplay.json.data.rev, 1);
    assert.equal(mYesReplay.json.data.answeredAt, mYes.json.data.answeredAt);

    // Stale conflicting answer returns 409 REV_CONFLICT with currentAnswer & currentRev.
    const conflict = await call(`/api/v1/guest/rsvp/${receptionId}`, {
      method: 'PUT',
      cookieName: guestSessionName,
      cookie: mansuriGuest1,
      csrf: mansuriCsrf1,
      body: { answer: 'NO', rev: 0 },
    });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.json.error.code, 'REV_CONFLICT');
    assert.equal(conflict.json.error.currentAnswer, 'YES');
    assert.equal(conflict.json.error.currentRev, 1);

    // Shah (NAMED card, Reception only) sees contactName, NO Mehendi, and gets 404 replying to Mehendi.
    const shahExchange = await call('/api/v1/guest/exchange', {
      method: 'POST',
      body: { token: shahToken },
    });
    const shahGuest = cookieValue(shahExchange, guestSessionName);
    const shahCsrf = guestCsrfToken(shahGuest);
    const shahInvite = await call('/api/v1/guest/invitation', {
      cookieName: guestSessionName,
      cookie: shahGuest,
    });
    assert.equal(shahInvite.status, 200);
    assert.equal(shahInvite.json.data.contactName, 'Shah family');
    assert.deepEqual(
      shahInvite.json.data.events.map((ev) => ev.name),
      ['Reception'],
    );
    assert.equal(
      (
        await call(`/api/v1/guest/rsvp/${mehendiId}`, {
          method: 'PUT',
          cookieName: guestSessionName,
          cookie: shahGuest,
          csrf: shahCsrf,
          body: { answer: 'YES', rev: 0 },
        })
      ).status,
      404,
    );

    // Patel replies YES to Reception.
    const patelExchange = await call('/api/v1/guest/exchange', {
      method: 'POST',
      body: { token: patelToken },
    });
    const patelGuest = cookieValue(patelExchange, guestSessionName);
    const patelCsrf = guestCsrfToken(patelGuest);
    assert.equal(
      (
        await call(`/api/v1/guest/rsvp/${receptionId}`, {
          method: 'PUT',
          cookieName: guestSessionName,
          cookie: patelGuest,
          csrf: patelCsrf,
          body: { answer: 'YES', rev: 0 },
        })
      ).status,
      200,
    );

    // Verify Reception totals = yes:2, no:0, pending:1 and Mehendi totals = yes:0, no:1, pending:0.
    const receptionDetail = await call(`/api/v1/events/${receptionId}`, {
      cookieName: sessionName,
      cookie: cookieA,
    });
    assert.deepEqual(receptionDetail.json.data.rsvpSummary, { yes: 2, no: 0, pending: 1 });
    assert.equal(receptionDetail.json.data.affectedCount, 3);
    const mehendiDetail = await call(`/api/v1/events/${mehendiId}`, {
      cookieName: sessionName,
      cookie: cookieA,
    });
    assert.deepEqual(mehendiDetail.json.data.rsvpSummary, { yes: 0, no: 1, pending: 0 });

    // Replace Mansuri link: old token & old guest session BOTH fail with 401; replies preserved!
    const mansuriLink2 = await call(`/api/v1/households/${mansuriId}/replace-link`, {
      method: 'POST',
      cookieName: sessionName,
      cookie: cookieA,
      csrf: csrfA,
      body: {},
    });
    const mansuriToken2 = mansuriLink2.json.data.inviteUrl.split('#token=')[1];
    assert.equal(
      (
        await call('/api/v1/guest/invitation', {
          cookieName: guestSessionName,
          cookie: mansuriGuest1,
        })
      ).status,
      401,
    );
    assert.equal(
      (await call('/api/v1/guest/exchange', { method: 'POST', body: { token: mansuriToken1 } }))
        .status,
      401,
    );
    const mansuriExchange2 = await call('/api/v1/guest/exchange', {
      method: 'POST',
      body: { token: mansuriToken2 },
    });
    const mansuriGuest2 = cookieValue(mansuriExchange2, guestSessionName);
    const mansuriInvite2 = await call('/api/v1/guest/invitation', {
      cookieName: guestSessionName,
      cookie: mansuriGuest2,
    });
    assert.equal(mansuriInvite2.status, 200);
    assert.equal(
      mansuriInvite2.json.data.events.find((ev) => ev.eventId === receptionId).answer,
      'YES',
    );
    assert.equal(
      mansuriInvite2.json.data.events.find((ev) => ev.eventId === mehendiId).answer,
      'NO',
    );

    // /guests and /invite SSR pages render cleanly.
    const guestsHtml = await fetch(`${origin}/guests`, {
      headers: { cookie: `${sessionName}=${cookieA}` },
    });
    assert.equal(guestsHtml.status, 200);
    assert.match(guestsHtml.headers.get('cache-control') ?? '', /no-store/);
    assert.ok((await guestsHtml.text()).includes('Mansuri family'));
    const inviteHtml = await fetch(`${origin}/invite`);
    assert.equal(inviteHtml.status, 200);

    // Guest logout clears only guest session.
    assert.equal(
      (
        await call('/api/v1/guest/logout', {
          method: 'POST',
          cookieName: guestSessionName,
          cookie: mansuriGuest2,
          body: {},
        })
      ).status,
      204,
    );
    assert.equal(
      (
        await call('/api/v1/guest/invitation', {
          cookieName: guestSessionName,
          cookie: mansuriGuest2,
        })
      ).status,
      401,
    );

    // A stale dashboard must not issue or rotate a link after the last function is removed.
    const unsent = await call('/api/v1/households', {
      method: 'POST',
      cookieName: sessionName,
      cookie: cookieA,
      csrf: csrfA,
      body: { contactName: 'New family', cardStyle: 'GENERAL', eventIds: [receptionId] },
    });
    assert.equal(unsent.status, 201);
    const removed = await call(`/api/v1/events/${receptionId}`, {
      method: 'DELETE',
      cookieName: sessionName,
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: receptionRes.json.data.event.rev },
    });
    assert.equal(removed.status, 204);
    const issueLink = (id) =>
      call(`/api/v1/households/${id}/replace-link`, {
        method: 'POST',
        cookieName: sessionName,
        cookie: cookieA,
        csrf: csrfA,
        body: {},
      });
    for (const family of [unsent.json.data.household, shahRes.json.data.household]) {
      const householdId = new Types.ObjectId(family.id);
      const query = { weddingId: memberA.weddingId, _id: householdId };
      const before = await households.findOne(query);
      const blocked = await issueLink(family.id);
      assert.equal(blocked.status, 409);
      assert.equal(blocked.json.error.code, 'NO_ACTIVE_EVENTS');
      assert.equal((await households.findOne(query)).inviteVersion, before.inviteVersion);
      assert.equal(
        await grants.countDocuments({ weddingId: memberA.weddingId, householdId }),
        family.id === shahId ? 1 : 0,
      );
    }
    const stillSignedIn = await call('/api/v1/guest/invitation', {
      cookieName: guestSessionName,
      cookie: shahGuest,
    });
    assert.equal(stillSignedIn.status, 200);
    assert.deepEqual(stillSignedIn.json.data.events, []);
    // Mansuri still has Mehendi.
    assert.equal((await issueLink(mansuriId)).status, 201);

    // Delete Patel household revokes open guest session immediately.
    assert.equal(
      (
        await call(`/api/v1/households/${patelId}`, {
          method: 'DELETE',
          cookieName: sessionName,
          cookie: cookieA,
          csrf: csrfA,
        })
      ).status,
      204,
    );
    assert.equal(
      (await call('/api/v1/guest/invitation', { cookieName: guestSessionName, cookie: patelGuest }))
        .status,
      401,
    );
  } finally {
    const grantDocs = weddingIds.length
      ? await grants
          .find({ weddingId: { $in: weddingIds } })
          .project({ _id: 1 })
          .toArray()
      : [];
    const grantIds = grantDocs.map((g) => g._id);
    if (grantIds.length) await sessions.deleteMany({ grantId: { $in: grantIds } });
    await sessions.deleteMany({ userId: { $in: ids } });
    if (weddingIds.length) {
      await grants.deleteMany({ weddingId: { $in: weddingIds } });
      await households.deleteMany({ weddingId: { $in: weddingIds } });
      await tasks.deleteMany({ weddingId: { $in: weddingIds } });
      await events.deleteMany({ weddingId: { $in: weddingIds } });
      await weddings.deleteMany({ _id: { $in: weddingIds } });
    }
    await members.deleteMany({ userId: { $in: ids } });
    await users.deleteMany({ _id: { $in: ids } });
    await db.close();
  }
});
