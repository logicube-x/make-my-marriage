import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { connectMongoDB } from '../src/server/mongodb.ts';

import './register-hooks.mjs';
const { saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { listUpcomingEvents } = await import('../src/modules/events/event.service.ts');
const { resolveSession, startSession, sessionName, csrfToken } =
  await import('../src/server/auth/session.ts');

const origin = 'http://localhost:3000';

async function api(path, { method = 'GET', cookie, csrf, body, headerOrigin = origin } = {}) {
  const headers = {};
  if (cookie) headers.cookie = `${sessionName}=${cookie}`;
  if (method !== 'GET') {
    headers.origin = headerOrigin;
    headers['content-type'] = 'application/json';
    if (csrf) headers['x-csrf-token'] = csrf;
  }
  const response = await fetch(origin + path, {
    method,
    headers,
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    redirect: 'manual',
  });
  const json = response.status === 204 ? null : await response.json();
  return { status: response.status, headers: response.headers, json };
}

test('events REST CRUD, isolation, validation, conflict handling and live-day guard', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  const db = await connectMongoDB();
  const users = db.collection('users');
  const members = db.collection('memberships');
  const weddings = db.collection('weddings');
  const events = db.collection('events');
  const tasks = db.collection('tasks');
  const sessions = db.collection('sessions');

  const ids = Array.from({ length: 3 }, () => new Types.ObjectId());
  const run = randomUUID();
  const weddingIds = [];

  try {
    await users.insertMany(
      ids.map((_id, i) => ({
        _id,
        emailKey: `events-${run}-${i}@example.invalid`,
        fullName: `Events QA ${i}`,
        sessionVersion: 0,
        ...(i < 2 && { verifiedAt: new Date() }),
      })),
    );

    // Create two verified weddings (A and B) via onboarding service.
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
    const rawLocal = await startSession({
      userId: ids[2].toString(),
      localOnly: true,
      sessionVersion: 0,
    });

    const setupA = await saveSetup(
      await resolveSession(rawA0),
      {
        creator: 'BRIDE',
        tradition: null,
        details: {
          bride: 'Asha ' + run,
          groom: 'Vikram',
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
          bride: 'Meera ' + run,
          groom: 'Rohan',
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
    const csrfLocal = csrfToken(rawLocal);

    const memberA = await members.findOne({ userId: ids[0] });
    const memberB = await members.findOne({ userId: ids[1] });
    assert.ok(memberA && memberB);
    weddingIds.push(memberA.weddingId, memberB.weddingId);

    const autoLogin = process.env.AUTH_DEV_AUTO_LOGIN === '1';
    // 401 unauthenticated and 403/401 local-only / 403 bad origin / missing CSRF.
    assert.equal((await api('/api/v1/events')).status, 401);
    assert.equal((await api('/api/v1/events', { cookie: rawLocal })).status, autoLogin ? 403 : 401);
    assert.equal(
      (
        await api('/api/v1/events', {
          method: 'POST',
          cookie: rawLocal,
          csrf: csrfLocal,
          body: { name: 'Haldi' },
        })
      ).status,
      autoLogin ? 403 : 401,
    );
    assert.equal(
      (await api('/api/v1/events', { method: 'POST', cookie: cookieA, body: { name: 'Haldi' } }))
        .status,
      403,
    );
    assert.equal(
      (
        await api('/api/v1/events', {
          method: 'POST',
          cookie: cookieA,
          csrf: csrfA,
          headerOrigin: 'https://evil.example',
          body: { name: 'Haldi' },
        })
      ).status,
      403,
    );

    // Reject unknown fields, status, and out-of-range coordinates.
    assert.equal(
      (
        await api('/api/v1/events', {
          method: 'POST',
          cookie: cookieA,
          csrf: csrfA,
          body: { name: 'Haldi', status: 'COMPLETED' },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await api('/api/v1/events', {
          method: 'POST',
          cookie: cookieA,
          csrf: csrfA,
          body: { name: 'Haldi', weddingId: memberB.weddingId.toString() },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await api('/api/v1/events', {
          method: 'POST',
          cookie: cookieA,
          csrf: csrfA,
          body: { name: 'Haldi', localTime: '18:00' },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await api('/api/v1/events', {
          method: 'POST',
          cookie: cookieA,
          csrf: csrfA,
          body: {
            name: 'Haldi',
            venue: { point: { type: 'Point', coordinates: [200, 23] } },
          },
        })
      ).status,
      400,
    );

    // Create undated, later dated, and earlier dated events in Wedding A.
    const undatedRes = await api('/api/v1/events', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: { name: 'Griha Pravesh' },
    });
    assert.equal(undatedRes.status, 201);

    const receptionRes = await api('/api/v1/events', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: {
        name: 'Reception',
        localDate: '2027-02-14',
        localTime: '20:00',
        venue: {
          name: 'Grand Lawn',
          address: 'CG Road, Ahmedabad',
          landmark: 'Near City Garden',
          placeId: 'ChIJ_test_place_123',
          point: { type: 'Point', coordinates: [72.5714, 23.0225] },
        },
      },
    });
    assert.equal(receptionRes.status, 201);
    const reception = receptionRes.json.data.event;
    assert.equal(reception.startsAt, '2027-02-14T14:30:00.000Z');
    assert.deepEqual(reception.venue.point.coordinates, [72.5714, 23.0225]);

    const mehendiRes = await api('/api/v1/events', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: { name: 'Mehendi', localDate: '2027-02-13', localTime: '16:00' },
    });
    assert.equal(mehendiRes.status, 201);
    const mehendi = mehendiRes.json.data.event;

    // Verify list ordering: dated first (Mehendi then Reception), undated separate (Griha Pravesh).
    const listRes = await api('/api/v1/events', { cookie: cookieA });
    assert.equal(listRes.status, 200);
    assert.match(listRes.headers.get('cache-control') ?? '', /no-store/);
    assert.deepEqual(
      listRes.json.data.dated.map((e) => e.name),
      ['Mehendi', 'Reception'],
    );
    assert.deepEqual(
      listRes.json.data.undated.map((e) => e.name),
      ['Griha Pravesh'],
    );

    // Cross-wedding isolation: Wedding B cannot read, patch, or delete Wedding A's event.
    assert.equal((await api(`/api/v1/events/${reception.id}`, { cookie: cookieB })).status, 404);
    assert.equal(
      (
        await api(`/api/v1/events/${reception.id}`, {
          method: 'PATCH',
          cookie: cookieB,
          csrf: csrfB,
          body: { rev: 0, name: 'Hijacked' },
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await api(`/api/v1/events/${reception.id}`, {
          method: 'DELETE',
          cookie: cookieB,
          csrf: csrfB,
          body: { rev: 0 },
        })
      ).status,
      404,
    );

    // SSR pages render with private, no-store.
    const eventsHtml = await fetch(`${origin}/events`, {
      headers: { cookie: `${sessionName}=${cookieA}` },
    });
    assert.equal(eventsHtml.status, 200);
    assert.match(eventsHtml.headers.get('cache-control') ?? '', /no-store/);
    const eventsBody = await eventsHtml.text();
    assert.ok(eventsBody.includes('Reception') && eventsBody.includes('Griha Pravesh'));

    const overviewHtml = await fetch(`${origin}/onboarding`, {
      headers: { cookie: `${sessionName}=${cookieA}` },
    });
    assert.equal(overviewHtml.status, 200);
    assert.ok((await overviewHtml.text()).includes('Upcoming events'));

    const detailHtmlB = await fetch(`${origin}/events/${reception.id}`, {
      headers: { cookie: `${sessionName}=${cookieB}` },
    });
    const detailBodyB = await detailHtmlB.text();
    assert.ok(detailBodyB.includes('Event unavailable') && !detailBodyB.includes('Grand Lawn'));

    // Reject status change on ordinary PATCH.
    assert.equal(
      (
        await api(`/api/v1/events/${reception.id}`, {
          method: 'PATCH',
          cookie: cookieA,
          csrf: csrfA,
          body: { rev: 0, status: 'IN_PROGRESS' },
        })
      ).status,
      400,
    );

    // Valid PATCH increments rev; stale rev returns 409 REV_CONFLICT with currentRev.
    const patchRes = await api(`/api/v1/events/${reception.id}`, {
      method: 'PATCH',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 0, localTime: '20:30' },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.json.data.event.rev, 1);
    assert.equal(patchRes.json.data.event.startsAt, '2027-02-14T15:00:00.000Z');

    const conflictRes = await api(`/api/v1/events/${reception.id}`, {
      method: 'PATCH',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 0, name: 'Stale' },
    });
    assert.equal(conflictRes.status, 409);
    assert.equal(conflictRes.json.error.code, 'REV_CONFLICT');
    assert.equal(conflictRes.json.error.currentRev, 1);

    // Editing another venue field or omitting placeId preserves the stored placeId.
    const venueEdit = await api(`/api/v1/events/${reception.id}`, {
      method: 'PATCH',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 1, venue: { name: 'Grand Lawn East' } },
    });
    assert.equal(venueEdit.status, 200);
    assert.equal(venueEdit.json.data.event.rev, 2);
    assert.equal(venueEdit.json.data.event.venue.name, 'Grand Lawn East');
    assert.equal(venueEdit.json.data.event.venue.placeId, 'ChIJ_test_place_123');
    assert.equal(venueEdit.json.data.event.venue.address, 'CG Road, Ahmedabad');

    // Setting localTime without a localDate is rejected on PATCH.
    assert.equal(
      (
        await api(`/api/v1/events/${mehendi.id}`, {
          method: 'PATCH',
          cookie: cookieA,
          csrf: csrfA,
          body: { rev: 0, localDate: null, localTime: '17:00' },
        })
      ).status,
      400,
    );

    // Clearing localDate alone also clears localTime and startsAt.
    const pastEventRes = await api('/api/v1/events', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: { name: 'Past Ritual', localDate: '2020-01-01', localTime: '09:00' },
    });
    assert.equal(pastEventRes.status, 201);
    const pastEvent = pastEventRes.json.data.event;
    // Past uncompleted event must not appear in Overview Upcoming events.
    const upcoming = await listUpcomingEvents(await resolveSession(cookieA), 4);
    assert.ok(upcoming);
    assert.equal(
      upcoming.events.some((item) => item.name === 'Past Ritual'),
      false,
    );
    const overviewAfterPast = await fetch(`${origin}/onboarding`, {
      headers: { cookie: `${sessionName}=${cookieA}` },
    });
    const overviewText = await overviewAfterPast.text();
    const upcomingSection = overviewText.match(
      /<section[^>]*aria-labelledby="upcoming-events-heading"[^>]*>[\s\S]*?<\/section>/,
    );
    assert.ok(upcomingSection);
    assert.ok(!upcomingSection[0].includes('Past Ritual'));

    const clearedDate = await api(`/api/v1/events/${pastEvent.id}`, {
      method: 'PATCH',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 0, localDate: null },
    });
    assert.equal(clearedDate.status, 200);
    assert.equal(clearedDate.json.data.event.localDate, undefined);
    assert.equal(clearedDate.json.data.event.localTime, undefined);
    assert.equal(clearedDate.json.data.event.startsAt, undefined);

    // localOnly account sees draft notice without misleading empty-section copy when enabled.
    if (autoLogin) {
      await saveSetup(
        await resolveSession(rawLocal),
        {
          creator: 'BRIDE',
          tradition: null,
          details: {
            bride: 'Local',
            groom: 'Draft',
            date: '',
            undecided: true,
            timeZone: 'Asia/Kolkata',
          },
        },
        null,
      );
      const localEventsHtml = await fetch(`${origin}/events`, {
        headers: { cookie: `${sessionName}=${rawLocal}` },
      });
      assert.equal(localEventsHtml.status, 200);
      const localEventsBody = await localEventsHtml.text();
      assert.ok(
        localEventsBody.includes('local auto-login draft account') &&
          !localEventsBody.includes('Every function has a scheduled date.'),
      );
    }

    // Changing wedding timeZone recomputes existing events' startsAt.
    const tzUpdate = await saveSetup(
      await resolveSession(cookieA),
      {
        creator: 'BRIDE',
        tradition: null,
        details: {
          bride: 'Asha ' + run,
          groom: 'Vikram',
          date: '2092-02-29',
          undecided: false,
          timeZone: 'Asia/Dubai',
        },
      },
      0,
    );
    assert.ok('saved' in tzUpdate);
    const shifted = await api(`/api/v1/events/${reception.id}`, { cookie: cookieA });
    assert.equal(shifted.status, 200);
    // 20:30 in Asia/Dubai (+04:00) is 16:30Z.
    assert.equal(shifted.json.data.event.startsAt, '2027-02-14T16:30:00.000Z');

    // Live-day guard: changing localTime of an event on its local day returns 403.
    const todayDubai = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Dubai' }).format(
      Date.now(),
    );
    const todayEventRes = await api('/api/v1/events', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: { name: 'Today Ritual', localDate: todayDubai, localTime: '10:00' },
    });
    assert.equal(todayEventRes.status, 201);
    const todayEvent = todayEventRes.json.data.event;
    const liveBlock = await api(`/api/v1/events/${todayEvent.id}`, {
      method: 'PATCH',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 0, localTime: '11:00' },
    });
    assert.equal(liveBlock.status, 403);
    assert.equal(liveBlock.json.error.code, 'LIVE_CHANGE_FORBIDDEN');
    // Editing non-schedule field (name) on today's event still works.
    const nonLiveEdit = await api(`/api/v1/events/${todayEvent.id}`, {
      method: 'PATCH',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 0, name: 'Today Ceremony' },
    });
    assert.equal(nonLiveEdit.status, 200);

    // Delete with stale rev returns 409; valid rev soft-removes and keeps Mehendi intact.
    assert.equal(
      (
        await api(`/api/v1/events/${reception.id}`, {
          method: 'DELETE',
          cookie: cookieA,
          csrf: csrfA,
          body: { rev: 0 },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await api(`/api/v1/events/${reception.id}`, {
          method: 'DELETE',
          cookie: cookieA,
          csrf: csrfA,
          body: { rev: 2 },
        })
      ).status,
      204,
    );
    assert.equal((await api(`/api/v1/events/${reception.id}`, { cookie: cookieA })).status, 404);
    assert.equal((await api(`/api/v1/events/${mehendi.id}`, { cookie: cookieA })).status, 200);
  } finally {
    await sessions.deleteMany({ userId: { $in: ids } });
    if (weddingIds.length) {
      await events.deleteMany({ weddingId: { $in: weddingIds } });
      await tasks.deleteMany({ weddingId: { $in: weddingIds } });
      await weddings.deleteMany({ _id: { $in: weddingIds } });
    }
    await members.deleteMany({ userId: { $in: ids } });
    await users.deleteMany({ _id: { $in: ids } });
    await db.close();
  }
});
