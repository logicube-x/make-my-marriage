import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { connectMongoDB } from '../src/server/mongodb.ts';

import './register-hooks.mjs';
const { readSetup, saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { resolveSession, startSession, sessionName, revoke, csrfToken, matchesCsrf } =
  await import('../src/server/auth/session.ts');

async function onboardingPage(raw) {
  const response = await fetch('http://localhost:3000/onboarding', {
    headers: { cookie: sessionName + '=' + raw },
    redirect: 'manual',
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  return response.text();
}

test('wedding setup, retry, isolation, local drafts and simultaneous changes', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  const db = await connectMongoDB();
  const users = db.collection('users');
  const members = db.collection('memberships');
  const weddings = db.collection('weddings');
  const ids = Array.from({ length: 3 }, () => new Types.ObjectId());
  const run = randomUUID();
  const userFilter = { userId: { $in: ids } };
  const plan = {
    creator: 'RELATIVE',
    tradition: 'Sikh',
    details: {
      bride: 'QA ' + run,
      groom: 'Demo',
      date: '2092-02-29',
      undecided: false,
      timeZone: 'Asia/Dubai',
    },
  };
  const blank = {
    creator: 'BRIDE',
    tradition: null,
    details: { bride: '', groom: '', date: '', undecided: true, timeZone: 'Asia/Kolkata' },
  };
  const session = (index, sessionVersion = 0) =>
    startSession({ userId: ids[index].toString(), localOnly: index === 2, sessionVersion });
  try {
    await users.insertMany(
      ids.map((_id, i) => ({
        _id,
        emailKey: run + i + '@example.invalid',
        fullName: 'QA Test',
        sessionVersion: 0,
        ...(i < 2 && { verifiedAt: new Date() }),
      })),
    );
    const revoked = await session(0);
    const beforeLogout = await resolveSession(revoked);
    await revoke(revoked);
    await assert.rejects(saveSetup(beforeLogout, plan, null), /Session changed/);
    assert.equal(await members.countDocuments({ userId: ids[0] }), 0);
    assert.equal(await weddings.countDocuments({ 'couple.brideName': plan.details.bride }), 0);

    const oldFirst = await session(0);
    const otherDevice = await session(0);
    const oldSecond = await session(1);
    const a = await resolveSession(oldFirst);
    const b = await resolveSession(oldSecond);
    assert.equal(await readSetup(a), null);
    for (const invalid of [
      { ...plan, weddingId: ids[1].toString() },
      { ...plan, role: 'ADMIN' },
      ...[
        { functions: ['  '], checklist: true },
        { functions: ['Roka', ' roka '], checklist: true },
        { functions: ['Roka'], checklist: 'yes' },
        { functions: ['Roka'], checklist: true, tasks: ['Injected'] },
        { functions: [{ name: 'Roka' }], checklist: true },
      ].map((selection) => ({ ...plan, selection })),
      { ...plan, creator: 'ADMIN' },
      { ...plan, tradition: 'other' },
      { ...plan, details: { ...plan.details, date: '2091-02-29' } },
      { ...plan, details: { ...plan.details, date: '2000-01-01' } },
      { ...plan, details: { ...plan.details, timeZone: 'bad' } },
    ])
      assert.ok('error' in (await saveSetup(a, invalid, null)));
    const concurrent = await Promise.all([saveSetup(a, plan, null), saveSetup(a, plan, null)]);
    assert.equal(concurrent.filter((x) => 'saved' in x).length, 1);
    assert.equal(await weddings.countDocuments({ 'couple.brideName': plan.details.bride }), 1);
    assert.equal(await members.countDocuments({ userId: ids[0] }), 1);
    const first = concurrent.find((x) => x.saved).rotation.value;
    const created = await saveSetup(b, blank, null);
    assert.deepEqual(created.saved, { ...blank, rev: 0 });
    const second = created.rotation.value;
    for (const prior of [oldFirst, otherDevice, oldSecond]) {
      assert.equal(await resolveSession(prior), null);
    }
    assert.ok(!matchesCsrf(first, csrfToken(oldFirst)));
    assert.ok(matchesCsrf(first, csrfToken(first)));
    const memberA = await resolveSession(first);
    const memberB = await resolveSession(second);
    assert.equal(memberA.membership.role, 'ADMIN');
    assert.equal(memberB.membership.role, 'ORGANISER');
    assert.notEqual(memberA.membership.weddingId, memberB.membership.weddingId);
    const firstPage = await onboardingPage(first);
    const secondPage = await onboardingPage(second);
    assert.ok(firstPage.includes(plan.details.bride) && firstPage.includes('29 February 2092'));
    assert.ok(firstPage.includes('role="timer"'));
    assert.ok(secondPage.includes('Date to be confirmed') && !secondPage.includes('role="timer"'));
    assert.ok(secondPage.includes('Set wedding date') && !secondPage.includes(plan.details.bride));
    assert.deepEqual(await readSetup(memberA), { ...plan, rev: 0 });
    assert.deepEqual(await saveSetup(memberA, plan, null), { saved: { ...plan, rev: 0 } });
    assert.ok('error' in (await saveSetup(memberA, blank, null)));
    const wedding = { _id: new Types.ObjectId(memberA.membership.weddingId) };
    const stored = await weddings.findOne(wedding);
    assert.equal(stored.state, 'DRAFT');
    assert.equal(stored.tradition, 'SIKH');
    assert.equal(stored.galleryEndAt.toISOString(), '2092-08-28T20:00:00.000Z');
    const updates = await Promise.all(
      ['Hindu', 'Jain'].map((tradition) => saveSetup(memberA, { ...plan, tradition }, 0)),
    );
    assert.equal(updates.filter((x) => 'saved' in x).length, 1);
    assert.equal((await readSetup(memberA)).rev, 1);
    const noDate = {
      ...plan,
      tradition: null,
      details: { ...plan.details, date: '', undecided: true },
    };
    assert.deepEqual(await saveSetup(memberA, noDate, 1), { saved: { ...noDate, rev: 2 } });
    assert.deepEqual(await readSetup(await resolveSession(await session(0, 1))), {
      ...noDate,
      rev: 2,
    });
    const cleared = await weddings.findOne(wedding);
    for (const key of ['weddingDate', 'tradition', 'galleryEndAt', 'contactsEndAt'])
      assert.ok(!(key in cleared));
    assert.deepEqual(await readSetup(memberB), { ...blank, rev: 0 });
    // Sydney clocks change after local midnight on 6 April and 5 October 2092.
    const sydney = (date) => ({
      ...blank,
      details: { ...blank.details, date, undecided: false, timeZone: 'Australia/Sydney' },
    });
    const weddingB = { _id: new Types.ObjectId(memberB.membership.weddingId) };
    assert.ok((await saveSetup(memberB, sydney('2091-10-06'), 0)).saved);
    assert.equal(
      (await weddings.findOne(weddingB)).galleryEndAt.toISOString(),
      '2092-04-05T13:00:00.000Z',
    );
    assert.ok((await saveSetup(memberB, sydney('2092-07-07'), 1)).saved);
    assert.equal(
      (await weddings.findOne(weddingB)).contactsEndAt.toISOString(),
      '2092-10-04T14:00:00.000Z',
    );

    // Existing weddings may be edited after their date, but a new past date is invalid.
    await weddings.updateOne(weddingB, { $set: { weddingDate: '2000-01-01' } });
    const past = sydney('2000-01-01');
    past.details.bride = 'Updated';
    assert.ok((await saveSetup(memberB, past, 2)).saved);
    assert.ok((await onboardingPage(second)).includes('Celebration complete'));
    assert.ok((await saveSetup(memberB, sydney('2000-01-02'), 3)).error);
    const changedZone = { ...past, details: { ...past.details, timeZone: 'Asia/Dubai' } };
    assert.ok((await saveSetup(memberB, changedZone, 3)).error);
    const selection = { functions: ['Roka', 'Family dinner'], checklist: true };
    const chosen = { ...noDate, tradition: 'Sikh', selection };
    const scope = { weddingId: wedding._id };
    const events = db.collection('events');
    const tasks = db.collection('tasks');
    const applied = await saveSetup(memberA, chosen, 2);
    assert.deepEqual(applied.saved.work.functions, selection.functions);
    // Only general tasks + tasks for selected functions (roka-maiyan, outfits) are created.
    assert.equal(applied.saved.work.tasks.length, 2);
    assert.equal(await tasks.countDocuments({ ...scope, dueOn: { $exists: true } }), 0);
    assert.deepEqual(await saveSetup(memberA, chosen, 2), applied);
    assert.deepEqual(await readSetup(await resolveSession(await session(0, 1))), applied.saved);
    assert.equal((await readSetup(memberB)).work, undefined);
    assert.equal(await events.countDocuments({ weddingId: weddingB._id }), 0);
    assert.equal(await tasks.countDocuments({ weddingId: weddingB._id }), 0);
    const fullSelection = {
      functions: ['Roka', 'Mehendi', 'Anand Karaj', 'Reception', 'Family dinner'],
      checklist: true,
    };
    const repeated = await Promise.all([
      saveSetup(memberA, { ...plan, selection: fullSelection }, 3),
      saveSetup(memberA, { ...plan, selection: fullSelection }, 3),
    ]);
    assert.ok(repeated.some((result) => result.saved));
    assert.equal(await events.countDocuments(scope), 5);
    assert.equal(await tasks.countDocuments(scope), 7);
    assert.equal(await tasks.countDocuments({ ...scope, dueOn: '2092-02-22' }), 7);
    await tasks.updateOne(
      { ...scope, templateKey: 'gurdwara' },
      { $set: { status: 'COMPLETED', completedAt: new Date() } },
    );
    await tasks.updateOne(
      { ...scope, templateKey: 'langar' },
      { $set: { dueMode: 'MANUAL', dueOn: '2092-01-01' } },
    );
    const moved = { ...plan, details: { ...plan.details, date: '2092-03-07' } };
    assert.deepEqual((await saveSetup(memberA, moved, 4)).saved.selection, fullSelection);
    assert.equal(await tasks.countDocuments({ ...scope, dueOn: '2092-02-29' }), 5);
    assert.ok((await saveSetup(memberA, noDate, 5)).saved);
    assert.equal(await tasks.countDocuments({ ...scope, dueOn: { $exists: false } }), 5);
    assert.equal((await tasks.findOne({ ...scope, templateKey: 'gurdwara' })).dueOn, '2092-02-22');
    assert.equal((await tasks.findOne({ ...scope, templateKey: 'langar' })).dueOn, '2092-01-01');
    assert.equal(await events.countDocuments(scope), 5);
    await weddings.updateOne(wedding, { $set: { state: 'DELETING' } });
    assert.equal(await readSetup(memberA), null);
    assert.ok('error' in (await saveSetup(memberA, plan, 2)));
    assert.ok(!(await onboardingPage(first)).includes(plan.details.bride));
    if (process.env.AUTH_DEV_AUTO_LOGIN === '1') {
      const localSession = await session(2);
      const local = await resolveSession(localSession);
      assert.deepEqual(await saveSetup(local, plan, null), { saved: { ...plan, rev: 0 } });
      const draftPage = await onboardingPage(localSession);
      assert.ok(draftPage.includes(plan.details.bride) && draftPage.includes('role="timer"'));
      assert.deepEqual(await readSetup(await resolveSession(await session(2))), {
        ...plan,
        rev: 0,
      });
      assert.deepEqual(await saveSetup(local, noDate, 0), { saved: { ...noDate, rev: 1 } });
      assert.ok('error' in (await saveSetup(local, plan, 0)));
      const localPlan = await saveSetup(local, chosen, 1);
      assert.deepEqual(localPlan.saved.work.functions, selection.functions);
      assert.equal(localPlan.saved.work.tasks.length, 2);
      assert.deepEqual(await readSetup(await resolveSession(await session(2))), localPlan.saved);
      assert.ok((await onboardingPage(localSession)).includes('Family dinner'));
      assert.equal(await members.countDocuments({ userId: ids[2] }), 0);
    }
  } finally {
    const owned = await members.find(userFilter).toArray();
    const scope = { weddingId: { $in: owned.map((row) => row.weddingId) } };
    await db.collection('events').deleteMany(scope);
    await db.collection('tasks').deleteMany(scope);
    await weddings.deleteMany({
      $or: [
        { _id: { $in: owned.map((row) => row.weddingId) } },
        { 'couple.brideName': plan.details.bride },
      ],
    });
    await members.deleteMany(userFilter);
    await db.collection('sessions').deleteMany(userFilter);
    await users.deleteMany({ _id: { $in: ids } });
    await db.close();
  }
});
