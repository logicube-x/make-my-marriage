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

test('expenses REST CRUD, idempotency, totals, pagination, conflicts, and isolation', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  const db = await connectMongoDB();
  const users = db.collection('users');
  const members = db.collection('memberships');
  const weddings = db.collection('weddings');
  const events = db.collection('events');
  const tasks = db.collection('tasks');
  const expenses = db.collection('expenses');
  const sessions = db.collection('sessions');

  const ids = Array.from({ length: 2 }, () => new Types.ObjectId());
  const run = randomUUID();
  const weddingIds = [];

  try {
    await users.insertMany(
      ids.map((_id, i) => ({
        _id,
        emailKey: `expenses-${run}-${i}@example.invalid`,
        fullName: `Expenses QA ${i}`,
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
        selection: { functions: ['Mehendi'], checklist: false },
        details: {
          bride: 'ExpA ' + run,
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
          bride: 'ExpB ' + run,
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

    // 401 unauthenticated, 403 missing CSRF, 403 bad Origin.
    assert.equal((await api('/api/v1/expenses')).status, 401);
    const venuePayload = {
      requestId: `req_venue_${run}`,
      description: 'Venue deposit',
      amountPaise: 3000000,
      payerName: 'Riya Sharma',
      method: 'BANK_TRANSFER',
      paidAt: '2026-12-20T06:30:00.000Z',
    };
    assert.equal(
      (await api('/api/v1/expenses', { method: 'POST', cookie: cookieA, body: venuePayload }))
        .status,
      403,
    );
    assert.equal(
      (
        await api('/api/v1/expenses', {
          method: 'POST',
          cookie: cookieA,
          csrf: csrfA,
          headerOrigin: 'https://evil.example',
          body: venuePayload,
        })
      ).status,
      403,
    );

    // Reject invalid amounts and unknown fields (e.g. budget).
    assert.equal(
      (
        await api('/api/v1/expenses', {
          method: 'POST',
          cookie: cookieA,
          csrf: csrfA,
          body: { ...venuePayload, requestId: `req_zero_${run}`, amountPaise: 0 },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await api('/api/v1/expenses', {
          method: 'POST',
          cookie: cookieA,
          csrf: csrfA,
          body: { ...venuePayload, requestId: `req_neg_${run}`, amountPaise: -500 },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await api('/api/v1/expenses', {
          method: 'POST',
          cookie: cookieA,
          csrf: csrfA,
          body: { ...venuePayload, requestId: `req_flt_${run}`, amountPaise: 100.5 },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await api('/api/v1/expenses', {
          method: 'POST',
          cookie: cookieA,
          csrf: csrfA,
          body: { ...venuePayload, requestId: `req_bud_${run}`, budget: 5000000 },
        })
      ).status,
      400,
    );

    // PRD F1 math: Venue deposit 30,000 + Flowers 8,500 + Photographer 16,500 = 55,000.
    const venueRes = await api('/api/v1/expenses', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: venuePayload,
    });
    assert.equal(venueRes.status, 201);
    assert.equal(venueRes.json.data.totalPaise, 3000000);
    assert.equal(venueRes.json.data.paymentCount, 1);

    // Identical retry returns 200 without duplicating or changing totalPaise.
    const replayRes = await api('/api/v1/expenses', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: venuePayload,
    });
    assert.equal(replayRes.status, 200);
    assert.equal(replayRes.json.data.expense.id, venueRes.json.data.expense.id);
    assert.equal(replayRes.json.data.totalPaise, 3000000);
    assert.equal(replayRes.json.data.paymentCount, 1);

    // Reused requestId with different payload returns 409 REQUEST_CONFLICT.
    const conflictKeyRes = await api('/api/v1/expenses', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: { ...venuePayload, amountPaise: 3100000 },
    });
    assert.equal(conflictKeyRes.status, 409);
    assert.equal(conflictKeyRes.json.error.code, 'REQUEST_CONFLICT');

    const flowersRes = await api('/api/v1/expenses', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: {
        requestId: `req_flowers_${run}`,
        description: 'Flowers',
        amountPaise: 850000,
        payerName: 'Meera Patel',
        method: 'UPI',
        paidAt: '2026-12-21T09:00:00.000Z',
      },
    });
    assert.equal(flowersRes.status, 201);

    const photoRes = await api('/api/v1/expenses', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: {
        requestId: `req_photo_${run}`,
        description: 'Photographer',
        amountPaise: 1650000,
        payerName: 'Kabir Mehta',
        method: 'UPI',
        paidAt: '2026-12-22T12:00:00.000Z',
      },
    });
    assert.equal(photoRes.status, 201);
    assert.equal(photoRes.json.data.totalPaise, 5500000);
    assert.equal(photoRes.json.data.paymentCount, 3);

    // New requestId with identical payerName & amountPaise IS allowed (both counted).
    const secondVenueRes = await api('/api/v1/expenses', {
      method: 'POST',
      cookie: cookieA,
      csrf: csrfA,
      body: {
        ...venuePayload,
        requestId: `req_venue_dup_${run}`,
        paidAt: '2026-12-19T06:30:00.000Z',
      },
    });
    assert.equal(secondVenueRes.status, 201);
    assert.equal(secondVenueRes.json.data.totalPaise, 8500000);
    assert.equal(secondVenueRes.json.data.paymentCount, 4);

    // Edit Flowers from 8,500 to 8,000 => rev: 1, total decreases by 500 (50000 paise).
    const flowersId = flowersRes.json.data.expense.id;
    const patchRes = await api(`/api/v1/expenses/${flowersId}`, {
      method: 'PATCH',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 0, amountPaise: 800000 },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.json.data.expense.rev, 1);
    assert.equal(patchRes.json.data.totalPaise, 8450000);

    // Stale PATCH returns 409 REV_CONFLICT with currentRev: 1.
    const stalePatchRes = await api(`/api/v1/expenses/${flowersId}`, {
      method: 'PATCH',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 0, amountPaise: 700000 },
    });
    assert.equal(stalePatchRes.status, 409);
    assert.equal(stalePatchRes.json.error.code, 'REV_CONFLICT');
    assert.equal(stalePatchRes.json.error.currentRev, 1);

    // Filter by method=UPI returns only 2 rows, while totalPaise stays the full wedding total.
    const upiRes = await api('/api/v1/expenses?method=UPI', { cookie: cookieA });
    assert.equal(upiRes.status, 200);
    assert.equal(upiRes.json.data.items.length, 2);
    assert.equal(upiRes.json.data.totalPaise, 8450000);
    assert.equal(upiRes.json.data.paymentCount, 4);

    // Cursor pagination (limit=2) returns all 4 newest-first with no duplicates.
    const page1 = await api('/api/v1/expenses?limit=2', { cookie: cookieA });
    assert.equal(page1.status, 200);
    assert.equal(page1.json.data.items.length, 2);
    assert.ok(page1.json.data.nextCursor);
    assert.deepEqual(
      page1.json.data.items.map((x) => x.description),
      ['Photographer', 'Flowers'],
    );
    assert.equal(page1.json.data.totalPaise, 8450000);

    const page2 = await api(
      `/api/v1/expenses?limit=2&cursor=${encodeURIComponent(page1.json.data.nextCursor)}`,
      { cookie: cookieA },
    );
    assert.equal(page2.status, 200);
    assert.equal(page2.json.data.items.length, 2);
    assert.equal(page2.json.data.nextCursor, null);
    assert.equal(page2.json.data.totalPaise, 8450000);

    // Cross-wedding isolation: Wedding B sees empty totals and gets 404 patching/deleting A's record.
    const listB = await api('/api/v1/expenses', { cookie: cookieB });
    assert.equal(listB.status, 200);
    assert.equal(listB.json.data.totalPaise, 0);
    assert.equal(listB.json.data.paymentCount, 0);

    assert.equal(
      (
        await api(`/api/v1/expenses/${flowersId}`, {
          method: 'PATCH',
          cookie: cookieB,
          csrf: csrfB,
          body: { rev: 1, amountPaise: 100 },
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await api(`/api/v1/expenses/${flowersId}`, {
          method: 'DELETE',
          cookie: cookieB,
          csrf: csrfB,
          body: { rev: 1, confirm: true },
        })
      ).status,
      404,
    );

    // Delete requires confirm: true and current rev; valid delete returns 204 and updates total.
    assert.equal(
      (
        await api(`/api/v1/expenses/${secondVenueRes.json.data.expense.id}`, {
          method: 'DELETE',
          cookie: cookieA,
          csrf: csrfA,
          body: { rev: 0 },
        })
      ).status,
      400,
    );
    const staleDelRes = await api(`/api/v1/expenses/${flowersId}`, {
      method: 'DELETE',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 0, confirm: true },
    });
    assert.equal(staleDelRes.status, 409);
    assert.equal(staleDelRes.json.error.code, 'REV_CONFLICT');
    assert.equal(staleDelRes.json.error.currentRev, 1);

    const delRes = await api(`/api/v1/expenses/${secondVenueRes.json.data.expense.id}`, {
      method: 'DELETE',
      cookie: cookieA,
      csrf: csrfA,
      body: { rev: 0, confirm: true },
    });
    assert.equal(delRes.status, 204);

    // Verify final totals match PRD F1 after editing Flowers to 8,000: 54,500 across 3 payments.
    const finalList = await api('/api/v1/expenses', { cookie: cookieA });
    assert.equal(finalList.status, 200);
    assert.equal(finalList.json.data.totalPaise, 5450000);
    assert.equal(finalList.json.data.paymentCount, 3);

    // SSR /expenses renders privately with the rupee total.
    const ssrRes = await fetch(`${origin}/expenses`, {
      headers: { cookie: `${sessionName}=${cookieA}` },
    });
    assert.equal(ssrRes.status, 200);
    assert.match(ssrRes.headers.get('cache-control') ?? '', /no-store/);
    const html = await ssrRes.text();
    assert.ok(html.includes('₹54,500'));
    assert.ok(html.includes('Photographer'));
  } finally {
    await sessions.deleteMany({ userId: { $in: ids } });
    if (weddingIds.length) {
      await expenses.deleteMany({ weddingId: { $in: weddingIds } });
      await events.deleteMany({ weddingId: { $in: weddingIds } });
      await tasks.deleteMany({ weddingId: { $in: weddingIds } });
      await weddings.deleteMany({ _id: { $in: weddingIds } });
    }
    await members.deleteMany({ userId: { $in: ids } });
    await users.deleteMany({ _id: { $in: ids } });
    await db.close();
  }
});
