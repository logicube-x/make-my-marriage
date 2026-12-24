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
  if (cookie) headers.cookie = `${sessionName}=${cookie}`;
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

function cookieFromSetCookie(response) {
  const value = response.headers.get('set-cookie');
  assert.ok(value);
  return value.split(';')[0].split('=')[1];
}

test('team invites, founding Admin handoff, last Organiser protection, and immediate removal', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  const db = await connectMongoDB();
  const users = db.collection('users');
  const members = db.collection('memberships');
  const weddings = db.collection('weddings');
  const grants = db.collection('accessGrants');
  const tasks = db.collection('tasks');
  const events = db.collection('events');
  const sessions = db.collection('sessions');

  // 0: Founding Admin (relative), 1: Bride (Organiser), 2: Helper (Admin), 3: Outsider (own wedding)
  const ids = Array.from({ length: 4 }, () => new Types.ObjectId());
  const run = randomUUID();
  const emails = ids.map((_, i) => `team-${run}-${i}@example.invalid`);
  const weddingIds = [];

  try {
    await users.insertMany(
      ids.map((_id, i) => ({
        _id,
        emailKey: emails[i],
        fullName: `Team QA ${i}`,
        sessionVersion: 0,
        verifiedAt: new Date(),
      })),
    );

    const rawFounder0 = await startSession({
      userId: ids[0].toString(),
      localOnly: false,
      sessionVersion: 0,
    });
    const rawBride = await startSession({
      userId: ids[1].toString(),
      localOnly: false,
      sessionVersion: 0,
    });
    const rawHelper = await startSession({
      userId: ids[2].toString(),
      localOnly: false,
      sessionVersion: 0,
    });
    const rawOutsider0 = await startSession({
      userId: ids[3].toString(),
      localOnly: false,
      sessionVersion: 0,
    });

    const founderSetup = await saveSetup(
      await resolveSession(rawFounder0),
      {
        creator: 'RELATIVE',
        tradition: null,
        details: {
          bride: 'TeamA ' + run,
          groom: 'Partner',
          date: '',
          undecided: true,
          timeZone: 'Asia/Kolkata',
        },
      },
      null,
    );
    const outsiderSetup = await saveSetup(
      await resolveSession(rawOutsider0),
      {
        creator: 'BRIDE',
        tradition: null,
        details: {
          bride: 'Outsider ' + run,
          groom: 'Other',
          date: '',
          undecided: true,
          timeZone: 'Asia/Kolkata',
        },
      },
      null,
    );
    assert.ok('saved' in founderSetup && founderSetup.rotation);
    assert.ok('saved' in outsiderSetup && outsiderSetup.rotation);

    const cookieFounder = founderSetup.rotation.value;
    const cookieOutsider = outsiderSetup.rotation.value;
    const csrfFounder = csrfToken(cookieFounder);
    const csrfBride0 = csrfToken(rawBride);
    const csrfHelper0 = csrfToken(rawHelper);
    const csrfOutsider = csrfToken(cookieOutsider);

    const founderMember = await members.findOne({ userId: ids[0] });
    const outsiderMember = await members.findOne({ userId: ids[3] });
    assert.ok(founderMember && outsiderMember);
    weddingIds.push(founderMember.weddingId, outsiderMember.weddingId);
    assert.equal(founderMember.role, 'ADMIN');

    // Founding Admin (before any Organiser joins) CAN invite both Bride (ORGANISER) and Helper (ADMIN).
    const brideInviteRes = await api('/api/v1/team/invites', {
      method: 'POST',
      cookie: cookieFounder,
      csrf: csrfFounder,
      body: { email: emails[1], role: 'ORGANISER' },
    });
    assert.equal(brideInviteRes.status, 201);
    const brideToken = brideInviteRes.json.data.inviteUrl.split('#token=')[1];
    assert.ok(brideToken && brideToken.length === 43);

    const helperInviteRes = await api('/api/v1/team/invites', {
      method: 'POST',
      cookie: cookieFounder,
      csrf: csrfFounder,
      body: { email: emails[2], role: 'ADMIN' },
    });
    assert.equal(helperInviteRes.status, 201);
    const helperToken = helperInviteRes.json.data.inviteUrl.split('#token=')[1];

    // Pending invite can be created and revoked.
    const extraInvite = await api('/api/v1/team/invites', {
      method: 'POST',
      cookie: cookieFounder,
      csrf: csrfFounder,
      body: { email: `revoke-${run}@example.invalid`, role: 'ADMIN' },
    });
    assert.equal(extraInvite.status, 201);
    const extraToken = extraInvite.json.data.inviteUrl.split('#token=')[1];
    assert.equal(
      (
        await api(`/api/v1/team/invites/${extraInvite.json.data.invite.id}`, {
          method: 'DELETE',
          cookie: cookieFounder,
          csrf: csrfFounder,
        })
      ).status,
      204,
    );
    assert.equal(
      (
        await api('/api/v1/team/accept', {
          method: 'POST',
          cookie: rawHelper,
          csrf: csrfHelper0,
          body: { token: extraToken },
        })
      ).status,
      404,
    );

    // Wrong email cannot accept Bride's invite.
    assert.equal(
      (
        await api('/api/v1/team/accept', {
          method: 'POST',
          cookie: rawHelper,
          csrf: csrfHelper0,
          body: { token: brideToken },
        })
      ).status,
      403,
    );

    // Already-joined outsider cannot accept an invite even if email matched (update check with own email).
    const outsiderInvite = await api('/api/v1/team/invites', {
      method: 'POST',
      cookie: cookieFounder,
      csrf: csrfFounder,
      body: { email: emails[3], role: 'ADMIN' },
    });
    assert.equal(outsiderInvite.status, 201);
    const outsiderToken = outsiderInvite.json.data.inviteUrl.split('#token=')[1];
    assert.equal(
      (
        await api('/api/v1/team/accept', {
          method: 'POST',
          cookie: cookieOutsider,
          csrf: csrfOutsider,
          body: { token: outsiderToken },
        })
      ).status,
      409,
    );

    // Helper accepts invite (session rotates).
    const helperAccept = await api('/api/v1/team/accept', {
      method: 'POST',
      cookie: rawHelper,
      csrf: csrfHelper0,
      body: { token: helperToken },
    });
    assert.equal(helperAccept.status, 201);
    const cookieHelper = cookieFromSetCookie(helperAccept);
    const helperMember = await members.findOne({ userId: ids[2] });
    assert.ok(helperMember && helperMember.role === 'ADMIN');

    // Bride accepts invite (session rotates) — now Organiser exists!
    const brideAccept = await api('/api/v1/team/accept', {
      method: 'POST',
      cookie: rawBride,
      csrf: csrfBride0,
      body: { token: brideToken },
    });
    assert.equal(brideAccept.status, 201);
    const cookieBride = cookieFromSetCookie(brideAccept);
    const csrfBride = csrfToken(cookieBride);
    const brideMember = await members.findOne({ userId: ids[1] });
    assert.ok(brideMember && brideMember.role === 'ORGANISER');

    // Reusing Bride's invite token fails.
    assert.equal(
      (
        await api('/api/v1/team/accept', {
          method: 'POST',
          cookie: cookieBride,
          csrf: csrfBride,
          body: { token: brideToken },
        })
      ).status,
      404,
    );

    // Once an Organiser joins, founding Admin can NO LONGER invite or remove members!
    assert.equal(
      (
        await api('/api/v1/team/invites', {
          method: 'POST',
          cookie: cookieFounder,
          csrf: csrfFounder,
          body: { email: `blocked-${run}@example.invalid`, role: 'ADMIN' },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await api(`/api/v1/members/${helperMember._id.toString()}`, {
          method: 'DELETE',
          cookie: cookieFounder,
          csrf: csrfFounder,
        })
      ).status,
      403,
    );
    const founderList = await api('/api/v1/members', { cookie: cookieFounder });
    assert.equal(founderList.status, 200);
    assert.equal(founderList.json.data.canManageTeam, false);
    assert.equal(founderList.json.data.invites.length, 0);

    // Assign a task to Helper before removing them.
    const assignedTaskRes = await api('/api/v1/tasks', {
      method: 'POST',
      cookie: cookieBride,
      csrf: csrfBride,
      body: { title: 'Coordinate pandit', assigneeId: helperMember._id.toString() },
    });
    assert.equal(assignedTaskRes.status, 201);
    const assignedTaskId = assignedTaskRes.json.data.task.id;

    // Last Organiser cannot be removed.
    assert.equal(
      (
        await api(`/api/v1/members/${brideMember._id.toString()}`, {
          method: 'DELETE',
          cookie: cookieBride,
          csrf: csrfBride,
        })
      ).status,
      409,
    );

    // /team SSR renders cleanly with no-store.
    const teamHtml = await fetch(`${origin}/team`, {
      headers: { cookie: `${sessionName}=${cookieBride}` },
    });
    assert.equal(teamHtml.status, 200);
    assert.match(teamHtml.headers.get('cache-control') ?? '', /no-store/);
    assert.ok((await teamHtml.text()).includes('Team QA 2'));

    // Organiser removes Helper: session revoked immediately and task unassigned!
    assert.equal(
      (
        await api(`/api/v1/members/${helperMember._id.toString()}`, {
          method: 'DELETE',
          cookie: cookieBride,
          csrf: csrfBride,
        })
      ).status,
      204,
    );
    assert.equal((await api('/api/v1/auth/me', { cookie: cookieHelper })).status, 401);
    assert.equal((await api('/api/v1/members', { cookie: cookieHelper })).status, 401);

    const taskAfterRemoval = await tasks.findOne({ _id: new Types.ObjectId(assignedTaskId) });
    assert.ok(taskAfterRemoval && !taskAfterRemoval.assigneeId);
  } finally {
    await sessions.deleteMany({ userId: { $in: ids } });
    if (weddingIds.length) {
      await grants.deleteMany({ weddingId: { $in: weddingIds } });
      await tasks.deleteMany({ weddingId: { $in: weddingIds } });
      await events.deleteMany({ weddingId: { $in: weddingIds } });
      await weddings.deleteMany({ _id: { $in: weddingIds } });
    }
    await members.deleteMany({ userId: { $in: ids } });
    await users.deleteMany({ _id: { $in: ids } });
    await db.close();
  }
});
