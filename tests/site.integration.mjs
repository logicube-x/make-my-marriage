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

test('Wedding Website draft/publish isolation, YouTube Live toggle, and STREAM vs FAMILY grant scopes', async () => {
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

  const ids = Array.from({ length: 2 }, () => new Types.ObjectId());
  const run = randomUUID();
  const slugA = `site-a-${run.slice(0, 8)}`;
  const slugB = `site-b-${run.slice(0, 8)}`;
  const weddingIds = [];

  try {
    await users.insertMany(
      ids.map((_id, i) => ({
        _id,
        emailKey: `site-${run}-${i}@example.invalid`,
        fullName: `Site QA ${i}`,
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
      userId: ids[1].toString(),
      localOnly: false,
      sessionVersion: 0,
    });

    const setupA = await saveSetup(
      await resolveSession(rawA),
      {
        creator: 'BRIDE',
        tradition: 'Hindu',
        selection: { functions: ['Sangeet'], checklist: false },
        details: {
          bride: 'Riya ' + run.slice(0, 6),
          groom: 'Kabir',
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
        creator: 'GROOM',
        tradition: null,
        details: {
          bride: 'OtherB ' + run.slice(0, 6),
          groom: 'PartnerB',
          date: '',
          undecided: true,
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
    const memberB = await members.findOne({ userId: ids[1] });
    assert.ok(memberA && memberB);
    weddingIds.push(memberA.weddingId, memberB.weddingId);

    const eventA = await events.findOne({ weddingId: memberA.weddingId, name: 'Sangeet' });
    assert.ok(eventA);

    // Create a FAMILY grant for Wedding A.
    const hhRes = await api('/api/v1/households', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: {
        contactName: 'Patel family',
        email: `patel-${run}@example.invalid`,
        cardStyle: 'GENERAL',
        eventIds: [eventA._id.toString()],
      },
    });
    assert.equal(hhRes.status, 201);
    const linkRes = await api(`/api/v1/households/${hhRes.json.data.household.id}/replace-link`, {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: {},
    });
    assert.equal(linkRes.status, 201);
    const familyToken = new URL(linkRes.json.data.inviteUrl).hash.slice('#token='.length);

    const famEx = await api('/api/v1/guest/exchange', {
      method: 'POST',
      body: { token: familyToken },
    });
    assert.equal(famEx.status, 200);
    assert.equal(famEx.json.data.kind, 'FAMILY');
    const familyCookie = famEx.headers
      .getSetCookie()
      .find((c) => c.startsWith('__Host-mmm-guest='))
      .split(';')[0];

    // 1. Before first publication, guest /site returns 404 NOT_PUBLISHED.
    const unpubRes = await api('/api/v1/guest/site', { cookie: familyCookie });
    assert.equal(unpubRes.status, 404);
    assert.equal(unpubRes.json.error.code, 'NOT_PUBLISHED');

    // 2. Save draft on Wedding A (rev 0 -> 1); still hidden from guest /site until published.
    const siteA0 = await api('/api/v1/site', { cookie: cookieA });
    assert.equal(siteA0.status, 200);
    const saveDraftRes = await api('/api/v1/site', {
      method: 'PUT',
      cookie: cookieA,
      csrf: csrfA,
      body: {
        rev: siteA0.json.data.rev,
        slug: slugA,
        draft: {
          templateKey: 'classic',
          theme: 'marigold',
          couple: { brideName: 'Riya', groomName: 'Kabir' },
          intro: 'Join us in Ahmedabad.',
          thankYou: 'Thank you for celebrating with us.',
        },
      },
    });
    assert.equal(saveDraftRes.status, 200);
    assert.equal(saveDraftRes.json.data.hasUnpublishedChanges, true);
    assert.equal((await api('/api/v1/guest/site', { cookie: familyCookie })).status, 404);

    // 3. Slug uniqueness: Wedding B cannot claim slugA (409 SLUG_TAKEN).
    const siteB0 = await api('/api/v1/site', { cookie: cookieB });
    const dupSlugRes = await api('/api/v1/site', {
      method: 'PUT',
      cookie: cookieB,
      csrf: csrfB,
      body: {
        rev: siteB0.json.data.rev,
        slug: slugA,
        draft: { templateKey: 'minimal', theme: 'ivory' },
      },
    });
    assert.equal(dupSlugRes.status, 409);
    assert.equal(dupSlugRes.json.error.code, 'SLUG_TAKEN');

    // 4. Stale rev publish fails with 409 REV_CONFLICT.
    const stalePub = await api('/api/v1/site/publish', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: siteA0.json.data.rev },
    });
    assert.equal(stalePub.status, 409);
    assert.equal(stalePub.json.error.code, 'REV_CONFLICT');

    // 5. Publish Wedding A's draft; guest /site now serves published snapshot.
    const pubRes = await api('/api/v1/site/publish', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: saveDraftRes.json.data.rev },
    });
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.json.data.hasUnpublishedChanges, false);
    assert.ok(pubRes.json.data.publishedAt);

    const guestSite = await api('/api/v1/guest/site', { cookie: familyCookie });
    assert.equal(guestSite.status, 200);
    assert.equal(guestSite.json.data.published.intro, 'Join us in Ahmedabad.');
    assert.equal(guestSite.json.data.published.theme, 'marigold');

    // Draft edit stays hidden until republished.
    const editDraft = await api('/api/v1/site', {
      method: 'PUT',
      cookie: cookieA,
      csrf: csrfA,
      body: {
        rev: pubRes.json.data.rev,
        slug: slugA,
        draft: {
          templateKey: 'royal',
          theme: 'forest',
          couple: { brideName: 'Riya', groomName: 'Kabir' },
          intro: 'SECRET DRAFT COPY',
        },
      },
    });
    assert.equal(editDraft.status, 200);
    assert.equal(editDraft.json.data.hasUnpublishedChanges, true);
    const guestSiteStillOld = await api('/api/v1/guest/site', { cookie: familyCookie });
    assert.equal(guestSiteStillOld.json.data.published.intro, 'Join us in Ahmedabad.');

    // 6. Save YouTube Live disabled -> guest stream hides youtubeId.
    const ytId = 'dQw4w9WgXcQ';
    const saveHidden = await api('/api/v1/stream', {
      method: 'PUT',
      cookie: cookieA,
      csrf: csrfA,
      body: { url: `https://www.youtube.com/live/${ytId}`, enabled: false },
    });
    assert.equal(saveHidden.status, 200);
    assert.equal(saveHidden.json.data.youtubeId, ytId);
    assert.equal(saveHidden.json.data.enabled, false);

    const guestHidden = await api('/api/v1/guest/stream', { cookie: familyCookie });
    assert.equal(guestHidden.status, 200);
    assert.equal(guestHidden.json.data.enabled, false);
    assert.equal(guestHidden.json.data.youtubeId, undefined);

    // Enable stream -> guest sees watchUrl.
    const saveEnabled = await api('/api/v1/stream', {
      method: 'PUT',
      cookie: cookieA,
      csrf: csrfA,
      body: { url: `https://youtu.be/${ytId}`, enabled: true },
    });
    assert.equal(saveEnabled.status, 200);
    assert.equal(saveEnabled.json.data.enabled, true);

    const guestLive = await api('/api/v1/guest/stream', { cookie: familyCookie });
    assert.equal(guestLive.status, 200);
    assert.equal(guestLive.json.data.enabled, true);
    assert.equal(guestLive.json.data.youtubeId, ytId);

    // 7. Create a STREAM-only link, exchange it, verify strict scope isolation.
    const createStreamLink = await api('/api/v1/links', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: { kind: 'STREAM', expiresInDays: 14 },
    });
    assert.equal(createStreamLink.status, 201);
    const streamLinkId = createStreamLink.json.data.link.id;
    const streamToken = new URL(createStreamLink.json.data.watchUrl).hash.slice('#token='.length);

    const streamEx = await api('/api/v1/guest/exchange', {
      method: 'POST',
      body: { token: streamToken },
    });
    assert.equal(streamEx.status, 200);
    assert.equal(streamEx.json.data.kind, 'STREAM');
    const streamCookie = streamEx.headers
      .getSetCookie()
      .find((c) => c.startsWith('__Host-mmm-guest='))
      .split(';')[0];

    // STREAM session CAN read /guest/stream, CANNOT read /guest/invitation, /guest/site, or PUT /guest/rsvp.
    assert.equal((await api('/api/v1/guest/stream', { cookie: streamCookie })).status, 200);
    assert.equal((await api('/api/v1/guest/invitation', { cookie: streamCookie })).status, 403);
    assert.equal((await api('/api/v1/guest/site', { cookie: streamCookie })).status, 403);
    const streamCsrf = (await api('/api/v1/auth/csrf?scope=GUEST', { cookie: streamCookie })).json
      .data.token;
    assert.equal(
      (
        await api(`/api/v1/guest/rsvp/${eventA._id.toString()}`, {
          method: 'PUT',
          cookie: streamCookie,
          csrf: streamCsrf,
          body: { answer: 'YES', rev: 0 },
        })
      ).status,
      403,
    );

    // Cross-wedding revoke is denied with 404.
    assert.equal(
      (
        await api(`/api/v1/links/${streamLinkId}`, {
          method: 'DELETE',
          cookie: cookieB,
          csrf: csrfB,
        })
      ).status,
      404,
    );

    // Revoking STREAM link returns 204 and immediately denies open stream session (401).
    assert.equal(
      (
        await api(`/api/v1/links/${streamLinkId}`, {
          method: 'DELETE',
          cookie: cookieA,
          csrf: csrfA,
        })
      ).status,
      204,
    );
    assert.equal((await api('/api/v1/guest/stream', { cookie: streamCookie })).status, 401);

    // SSR /website and /live-streaming render privately with no-store.
    for (const path of ['/website', '/live-streaming']) {
      const ssr = await fetch(`${origin}${path}`, { headers: { cookie: cookieA } });
      assert.equal(ssr.status, 200);
      assert.match(ssr.headers.get('cache-control') ?? '', /no-store/);
    }

    // Confirm Wedding B can still use its own distinct slug.
    assert.equal(
      (
        await api('/api/v1/site', {
          method: 'PUT',
          cookie: cookieB,
          csrf: csrfB,
          body: {
            rev: siteB0.json.data.rev,
            slug: slugB,
            draft: { templateKey: 'minimal', theme: 'ivory' },
          },
        })
      ).status,
      200,
    );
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
