import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { connectMongoDB } from '../src/server/mongodb.ts';

import './register-hooks.mjs';
const { saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { listTaskAlerts } = await import('../src/modules/tasks/task.service.ts');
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

test('tasks REST CRUD, isolation, event links, alerts, and wedding activation', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  const db = await connectMongoDB();
  const users = db.collection('users');
  const members = db.collection('memberships');
  const weddings = db.collection('weddings');
  const events = db.collection('events');
  const tasks = db.collection('tasks');
  const sessions = db.collection('sessions');

  const ids = Array.from({ length: 2 }, () => new Types.ObjectId());
  const run = randomUUID();
  const weddingIds = [];

  try {
    await users.insertMany(
      ids.map((_id, i) => ({
        _id,
        emailKey: `tasks-${run}-${i}@example.invalid`,
        fullName: `Tasks QA ${i}`,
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
        tradition: 'Hindu',
        selection: { functions: ['Mehendi'], checklist: true },
        details: {
          bride: 'TaskA ' + run,
          groom: 'PartnerA',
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
          bride: 'TaskB ' + run,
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

    const cookieA = setupA.rotation.value;
    const cookieB = setupB.rotation.value;
    const csrfA = csrfToken(cookieA);
    const csrfB = csrfToken(cookieB);

    const memberA = await members.findOne({ userId: ids[0] });
    const memberB = await members.findOne({ userId: ids[1] });
    assert.ok(memberA && memberB);
    weddingIds.push(memberA.weddingId, memberB.weddingId);

    const eventA = await events.findOne({ weddingId: memberA.weddingId, name: 'Mehendi' });
    assert.ok(eventA);
    const eventBRes = await api('/api/v1/events', {
      method: 'POST',
      cookie: cookieB,
      csrf: csrfB,
      body: { name: 'Wedding B Reception' },
    });
    assert.equal(eventBRes.status, 201);
    const eventBId = eventBRes.json.data.event.id;

    // 401 unauthenticated, 403 missing CSRF, 400 unknown filter.
    assert.equal((await api('/api/v1/tasks')).status, 401);
    assert.equal(
      (await api('/api/v1/tasks', { method: 'POST', cookie: cookieA, body: { title: 'Test' } }))
        .status,
      403,
    );
    assert.equal((await api('/api/v1/tasks?bogus=1', { cookie: cookieA })).status, 400);

    // Cross-wedding eventId and assigneeId are rejected with 404.
    assert.equal(
      (
        await api('/api/v1/tasks', {
          method: 'POST',
          cookie: cookieA,
          csrf: csrfA,
          body: { title: 'Bad Event Link', eventId: eventBId },
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await api('/api/v1/tasks', {
          method: 'POST',
          cookie: cookieA,
          csrf: csrfA,
          body: { title: 'Bad Assignee Link', assigneeId: memberB._id.toString() },
        })
      ).status,
      404,
    );

    // Create an overdue MANUAL task linked to Mehendi and assigned to memberA.
    const overdueRes = await api('/api/v1/tasks', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: {
        title: 'Confirm henna artist',
        eventId: eventA._id.toString(),
        assigneeId: memberA._id.toString(),
        dueOn: '2020-01-01',
      },
    });
    assert.equal(overdueRes.status, 201);
    const overdueTask = overdueRes.json.data.task;
    assert.equal(overdueTask.dueMode, 'MANUAL');
    assert.equal(overdueTask.overdue, true);
    assert.equal(overdueTask.eventName, 'Mehendi');
    assert.equal(overdueTask.assigneeName, 'Tasks QA 0');

    // Cross-wedding read/patch/delete isolation.
    assert.equal(
      (
        await api(`/api/v1/tasks/${overdueTask.id}`, {
          method: 'PATCH',
          cookie: cookieB,
          csrf: csrfB,
          body: { status: 'COMPLETED' },
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await api(`/api/v1/tasks/${overdueTask.id}`, {
          method: 'DELETE',
          cookie: cookieB,
          csrf: csrfB,
        })
      ).status,
      404,
    );

    // Create an undated task (dueMode NONE).
    const undatedRes = await api('/api/v1/tasks', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: { title: 'Order welcome baskets' },
    });
    assert.equal(undatedRes.status, 201);
    assert.equal(undatedRes.json.data.task.dueMode, 'NONE');
    assert.equal(undatedRes.json.data.task.overdue, false);

    // Filters work and return matching counts.
    const filtered = await api(`/api/v1/tasks?eventId=${eventA._id.toString()}`, {
      cookie: cookieA,
    });
    assert.equal(filtered.status, 200);
    assert.deepEqual(
      filtered.json.data.items.map((item) => item.title),
      ['Confirm henna artist'],
    );
    assert.equal(filtered.json.data.counts.overdue, 1);

    // Events list and mini-dashboard reflect real linked task counts.
    const eventsList = await api('/api/v1/events', { cookie: cookieA });
    assert.equal(eventsList.status, 200);
    const mehendiSummary = eventsList.json.data.undated.find((e) => e.name === 'Mehendi');
    assert.equal(mehendiSummary.pendingTaskCount, 1);

    const eventDetail = await api(`/api/v1/events/${eventA._id.toString()}`, { cookie: cookieA });
    assert.equal(eventDetail.status, 200);
    assert.equal(eventDetail.json.data.tasks.length, 1);
    assert.equal(eventDetail.json.data.tasks[0].title, 'Confirm henna artist');

    // Important alerts include the overdue task on service and /onboarding SSR.
    const alerts = await listTaskAlerts(await resolveSession(cookieA));
    assert.ok(alerts);
    assert.deepEqual(
      alerts.overdueTasks.map((t) => t.title),
      ['Confirm henna artist'],
    );
    const overviewHtml = await fetch(`${origin}/onboarding`, {
      headers: { cookie: `${sessionName}=${cookieA}` },
    });
    assert.equal(overviewHtml.status, 200);
    const overviewText = await overviewHtml.text();
    assert.ok(
      overviewText.includes('Important alerts') && overviewText.includes('Confirm henna artist'),
    );

    // /tasks SSR renders with no-store.
    const tasksHtml = await fetch(`${origin}/tasks`, {
      headers: { cookie: `${sessionName}=${cookieA}` },
    });
    assert.equal(tasksHtml.status, 200);
    assert.match(tasksHtml.headers.get('cache-control') ?? '', /no-store/);
    assert.ok((await tasksHtml.text()).includes('Confirm henna artist'));

    // Wedding starts DRAFT; completing a task promotes it to ACTIVE and clears the overdue alert.
    assert.equal((await weddings.findOne({ _id: memberA.weddingId })).state, 'DRAFT');
    const completeRes = await api(`/api/v1/tasks/${overdueTask.id}`, {
      method: 'PATCH',
      cookie: cookieA,
      csrf: csrfA,
      body: { status: 'COMPLETED' },
    });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.json.data.task.status, 'COMPLETED');
    assert.equal(completeRes.json.data.task.overdue, false);
    assert.ok(completeRes.json.data.task.completedAt);
    assert.equal((await weddings.findOne({ _id: memberA.weddingId })).state, 'ACTIVE');

    const alertsAfter = await listTaskAlerts(await resolveSession(cookieA));
    assert.equal(alertsAfter.overdueTasks.length, 0);

    // Moving the wedding date shifts pending AUTO tasks but leaves MANUAL/COMPLETED fixed.
    const moved = await saveSetup(
      await resolveSession(cookieA),
      {
        creator: 'BRIDE',
        tradition: 'Hindu',
        details: {
          bride: 'TaskA ' + run,
          groom: 'PartnerA',
          date: '2092-03-07',
          undecided: false,
          timeZone: 'Asia/Kolkata',
        },
      },
      0,
    );
    assert.ok('saved' in moved);
    const manualAfterMove = await tasks.findOne({ _id: new Types.ObjectId(overdueTask.id) });
    assert.equal(manualAfterMove.dueOn, '2020-01-01');
    const autoTask = await tasks.findOne({ weddingId: memberA.weddingId, dueMode: 'AUTO' });
    assert.equal(autoTask.dueOn, '2092-02-29');

    // Delete undated task with empty body succeeds (204).
    const deleteRes = await api(`/api/v1/tasks/${undatedRes.json.data.task.id}`, {
      method: 'DELETE',
      cookie: cookieA,
      csrf: csrfA,
    });
    assert.equal(deleteRes.status, 204);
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
