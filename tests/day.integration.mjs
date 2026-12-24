import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { connectMongoDB } from '../src/server/mongodb.ts';

import './register-hooks.mjs';
const { saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { resolveSession, startSession, sessionName, csrfToken } =
  await import('../src/server/auth/session.ts');

const origin = 'http://localhost:3000';

async function api(path, { method = 'GET', cookie, csrf, body, headerOrigin = origin } = {}) {
  const headers = {};
  if (cookie) headers.cookie = cookie;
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

test('Wedding Day Mode enforces Admin-only access, updates live schedule & status, preserves RSVPs, and isolates weddings', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  const db = await connectMongoDB();
  const users = db.collection('users');
  const members = db.collection('memberships');
  const weddings = db.collection('weddings');
  const events = db.collection('events');
  const tasks = db.collection('tasks');
  const households = db.collection('households');
  const grants = db.collection('accessGrants');
  const sessions = db.collection('sessions');

  // 0: Wedding A Admin (RELATIVE), 1: Wedding A Organiser (accepted), 2: Wedding B Admin (RELATIVE).
  const ids = Array.from({ length: 3 }, () => new Types.ObjectId());
  const run = randomUUID();
  const weddingIds = [];

  try {
    await users.insertMany(
      ids.map((_id, i) => ({
        _id,
        emailKey: `day-${run}-${i}@example.invalid`,
        fullName: `Day QA ${i}`,
        sessionVersion: 0,
        verifiedAt: new Date(),
      })),
    );

    const rawA = await startSession({
      userId: ids[0].toString(),
      localOnly: false,
      sessionVersion: 0,
    });
    const rawB = await startSession({
      userId: ids[2].toString(),
      localOnly: false,
      sessionVersion: 0,
    });

    const setupA = await saveSetup(
      await resolveSession(rawA),
      {
        creator: 'RELATIVE',
        tradition: 'Hindu',
        selection: { functions: ['Mehendi'], checklist: false },
        details: {
          bride: 'DayBride ' + run,
          groom: 'DayGroom',
          date: '2027-02-14',
          undecided: false,
          timeZone: 'Asia/Kolkata',
        },
      },
      null,
    );
    const setupB = await saveSetup(
      await resolveSession(rawB),
      {
        creator: 'RELATIVE',
        tradition: null,
        details: {
          bride: 'OtherB ' + run,
          groom: 'PartnerB',
          date: '2027-02-14',
          undecided: false,
          timeZone: 'Asia/Kolkata',
        },
      },
      null,
    );
    assert.ok('saved' in setupA && setupA.rotation);
    assert.ok('saved' in setupB && setupB.rotation);

    const tokenA = setupA.rotation.value;
    const tokenB = setupB.rotation.value;
    const cookieA = `${sessionName}=${tokenA}`;
    const cookieB = `${sessionName}=${tokenB}`;
    const csrfA = csrfToken(tokenA);
    const csrfB = csrfToken(tokenB);

    const memberA = await members.findOne({ userId: ids[0] });
    const memberB = await members.findOne({ userId: ids[2] });
    assert.ok(memberA && memberB);
    assert.equal(memberA.role, 'ADMIN');
    weddingIds.push(memberA.weddingId, memberB.weddingId);

    // Add an ORGANISER to Wedding A directly so we can test Admin-only vs Organiser 403.
    await members.insertOne({
      userId: ids[1],
      weddingId: memberA.weddingId,
      role: 'ORGANISER',
    });
    const tokenOrg = await startSession({
      userId: ids[1].toString(),
      localOnly: false,
      sessionVersion: 0,
    });
    const cookieOrg = `${sessionName}=${tokenOrg}`;
    const csrfOrg = csrfToken(tokenOrg);

    // Create Mehendi (11:00) and Reception (19:00) on 2027-02-14 for Wedding A.
    const mehendiRes = await api('/api/v1/events', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: { name: 'Haldi Morning', localDate: '2027-02-14', localTime: '11:00' },
    });
    const receptionRes = await api('/api/v1/events', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: { name: 'Reception', localDate: '2027-02-14', localTime: '19:00' },
    });
    assert.equal(mehendiRes.status, 201);
    assert.equal(receptionRes.status, 201);
    const receptionId = receptionRes.json.data.event.id;

    // Create a household invited to Reception and issue a guest link + submit YES RSVP.
    const hhRes = await api('/api/v1/households', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: {
        contactName: 'Shah family',
        email: `shah-${run}@example.invalid`,
        cardStyle: 'NAMED',
        eventIds: [receptionId],
      },
    });
    assert.equal(hhRes.status, 201);
    const hhId = hhRes.json.data.household.id;

    const linkRes = await api(`/api/v1/households/${hhId}/replace-link`, {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: {},
    });
    assert.equal(linkRes.status, 201);
    const inviteToken = new URL(linkRes.json.data.inviteUrl).hash.slice('#token='.length);

    const exRes = await api('/api/v1/guest/exchange', {
      method: 'POST',
      body: { token: inviteToken },
    });
    assert.equal(exRes.status, 200);
    const guestCookieRaw = exRes.headers
      .getSetCookie()
      .find((c) => c.startsWith('__Host-mmm-guest='));
    assert.ok(guestCookieRaw);
    const guestCookie = guestCookieRaw.split(';')[0];

    const guestCsrfRes = await api('/api/v1/auth/csrf?scope=GUEST', { cookie: guestCookie });
    assert.equal(guestCsrfRes.status, 200);
    const rsvpRes = await api(`/api/v1/guest/rsvp/${receptionId}`, {
      method: 'PUT',
      cookie: guestCookie,
      csrf: guestCsrfRes.json.data.token,
      body: { answer: 'YES', rev: 0 },
    });
    assert.equal(rsvpRes.status, 200);
    assert.equal(rsvpRes.json.data.answer, 'YES');

    // 1. Unauthenticated -> 401; Guest cookie -> 401 on team /day routes.
    assert.equal((await api('/api/v1/day')).status, 401);
    assert.equal((await api('/api/v1/day', { cookie: guestCookie })).status, 401);

    // 2. Organiser gets 403 ADMIN_ONLY on direct GET /day and PATCH /day/events/[id].
    const orgGet = await api('/api/v1/day?date=2027-02-14', { cookie: cookieOrg });
    assert.equal(orgGet.status, 403);
    assert.equal(orgGet.json.error.code, 'ADMIN_ONLY');

    const orgPatch = await api(`/api/v1/day/events/${receptionId}`, {
      method: 'PATCH',
      cookie: cookieOrg,
      csrf: csrfOrg,
      body: { rev: 0, localTime: '20:00' },
    });
    assert.equal(orgPatch.status, 403);
    assert.equal(orgPatch.json.error.code, 'ADMIN_ONLY');

    // SSR /day for Organiser shows calm restricted card and does not expose live controls.
    const orgSsr = await fetch(`${origin}/day`, { headers: { cookie: cookieOrg } });
    assert.equal(orgSsr.status, 200);
    assert.match(orgSsr.headers.get('cache-control') ?? '', /no-store/);
    const orgHtml = await orgSsr.text();
    assert.ok(orgHtml.includes('Wedding Day Mode is for Admins'));
    assert.ok(!orgHtml.includes('Delay / change time'));

    // 3. Admin reads schedule for 2027-02-14, sorted chronologically.
    const dayRes = await api('/api/v1/day?date=2027-02-14', { cookie: cookieA });
    assert.equal(dayRes.status, 200);
    assert.equal(dayRes.json.data.events.length, 2);
    assert.deepEqual(
      dayRes.json.data.events.map((e) => e.name),
      ['Haldi Morning', 'Reception'],
    );
    assert.equal(dayRes.json.data.events[1].attendingCount, 1);

    // 4. Reject unknown query param and unknown patch fields.
    assert.equal((await api('/api/v1/day?bad=1', { cookie: cookieA })).status, 400);
    assert.equal(
      (
        await api(`/api/v1/day/events/${receptionId}`, {
          method: 'PATCH',
          cookie: cookieA,
          csrf: csrfA,
          body: { rev: 0, name: 'Renamed' },
        })
      ).status,
      400,
    );

    // 5. Cross-wedding isolation: Wedding B Admin gets 404 on Wedding A's event.
    assert.equal(
      (
        await api(`/api/v1/day/events/${receptionId}`, {
          method: 'PATCH',
          cookie: cookieB,
          csrf: csrfB,
          body: { rev: 0, localTime: '20:00' },
        })
      ).status,
      404,
    );

    // 6. Delay Reception 19:00 -> 20:00 (IST -> 14:30:00Z). Affected count = 1, Mehendi unchanged.
    const delayRes = await api(`/api/v1/day/events/${receptionId}`, {
      method: 'PATCH',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 0, localTime: '20:00' },
    });
    assert.equal(delayRes.status, 200);
    assert.equal(delayRes.json.data.event.localTime, '20:00');
    assert.equal(delayRes.json.data.event.startsAt, '2027-02-14T14:30:00.000Z');
    assert.equal(delayRes.json.data.event.rev, 1);
    assert.equal(delayRes.json.data.affectedCount, 1);

    // Stale rev returns 409 REV_CONFLICT with currentRev: 1.
    const staleRes = await api(`/api/v1/day/events/${receptionId}`, {
      method: 'PATCH',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 0, status: 'IN_PROGRESS' },
    });
    assert.equal(staleRes.status, 409);
    assert.equal(staleRes.json.error.code, 'REV_CONFLICT');
    assert.equal(staleRes.json.error.currentRev, 1);

    // Haldi Morning keeps 11:00 and rev 0.
    const afterDay = await api('/api/v1/day?date=2027-02-14', { cookie: cookieA });
    assert.equal(afterDay.json.data.events[0].localTime, '11:00');
    assert.equal(afterDay.json.data.events[0].rev, 0);

    // Guest invitation immediately reflects 20:00 while preserving RSVP YES!
    const invRes = await api('/api/v1/guest/invitation', { cookie: guestCookie });
    assert.equal(invRes.status, 200);
    assert.equal(invRes.json.data.events.length, 1);
    assert.equal(invRes.json.data.events[0].localTime, '20:00');
    assert.equal(invRes.json.data.events[0].answer, 'YES');

    // 7. Admin moves Reception status to IN_PROGRESS then COMPLETED.
    const startRes = await api(`/api/v1/day/events/${receptionId}`, {
      method: 'PATCH',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 1, status: 'IN_PROGRESS' },
    });
    assert.equal(startRes.status, 200);
    assert.equal(startRes.json.data.event.status, 'IN_PROGRESS');

    const doneRes = await api(`/api/v1/day/events/${receptionId}`, {
      method: 'PATCH',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 2, status: 'COMPLETED' },
    });
    assert.equal(doneRes.status, 200);
    assert.equal(doneRes.json.data.event.status, 'COMPLETED');

    // SSR /day for Admin shows controls privately.
    const adminSsr = await fetch(`${origin}/day`, { headers: { cookie: cookieA } });
    assert.equal(adminSsr.status, 200);
    assert.match(adminSsr.headers.get('cache-control') ?? '', /no-store/);
    const adminHtml = await adminSsr.text();
    assert.ok(adminHtml.includes('ADMIN ONLY'));
    assert.ok(adminHtml.includes('Auto-refreshes every 15s'));
  } finally {
    const grantIds = weddingIds.length
      ? (
          await grants
            .find({ weddingId: { $in: weddingIds } })
            .project({ _id: 1 })
            .toArray()
        ).map((doc) => doc._id)
      : [];
    await sessions.deleteMany({
      $or: [{ userId: { $in: ids } }, ...(grantIds.length ? [{ grantId: { $in: grantIds } }] : [])],
    });
    if (weddingIds.length) {
      await grants.deleteMany({ weddingId: { $in: weddingIds } });
      await households.deleteMany({ weddingId: { $in: weddingIds } });
      await events.deleteMany({ weddingId: { $in: weddingIds } });
      await tasks.deleteMany({ weddingId: { $in: weddingIds } });
      await weddings.deleteMany({ _id: { $in: weddingIds } });
    }
    await members.deleteMany({ userId: { $in: ids } });
    await users.deleteMany({ _id: { $in: ids } });
    await db.close();
  }
});
