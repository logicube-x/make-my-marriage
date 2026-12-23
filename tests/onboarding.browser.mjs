import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { chromium } from 'playwright';
import { connectMongoDB } from '../src/server/mongodb.ts';
import './register-hooks.mjs';

const { sessionName, startSession } = await import('../src/server/auth/session.ts');
const origin = 'http://localhost:3000';

test('verified setup rotates the cookie, keeps skipped details and allows wedding-day edits', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  const db = await connectMongoDB();
  const userId = new Types.ObjectId();
  const members = db.collection('memberships');
  const weddings = db.collection('weddings');
  const users = db.collection('users');
  let browser;
  try {
    browser = await chromium.launch();
    await users.insertOne({
      _id: userId,
      emailKey: randomUUID() + '@example.invalid',
      fullName: 'Test Planner',
      sessionVersion: 0,
      verifiedAt: new Date(),
    });
    const raw = await startSession({
      userId: userId.toString(),
      sessionVersion: 0,
      localOnly: false,
    });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies([
      {
        name: sessionName,
        value: raw,
        domain: 'localhost',
        path: '/',
        secure: true,
        httpOnly: true,
      },
    ]);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const click = (name) => page.getByRole('button', { name, exact: true }).click();
    const dashboard = () => page.getByRole('heading', { name: 'Overview' }).waitFor();
    await page.goto(origin + '/onboarding');
    await page.getByText("I'm the bride", { exact: true }).click();
    await click('Continue');
    await page.locator('#bride-name').fill('Riya');
    await page.locator('#groom-name').fill('Kabir');
    await page.locator('#wedding-date').fill('2092-04-05');
    await page.locator('#wedding-timezone').selectOption('Australia/Sydney');
    await click('Continue');
    await page.getByText('Sikh Wedding', { exact: true }).click();
    await click('Continue to dashboard');
    await dashboard();
    const cookie = (await context.cookies()).find((item) => item.name === sessionName);
    assert.ok(
      cookie?.secure && cookie.httpOnly && cookie.sameSite === 'Lax' && cookie.value !== raw,
    );
    const old = await fetch(origin + '/api/v1/auth/me', {
      headers: { cookie: sessionName + '=' + raw },
    });
    assert.equal(old.status, 401);
    const { weddingId } = await members.findOne({ userId });
    const read = () => weddings.findOne({ _id: weddingId });
    const original = await read();
    assert.deepEqual(original.couple, { brideName: 'Riya', groomName: 'Kabir' });
    assert.equal(original.weddingDate, '2092-04-05');
    assert.equal(original.timeZone, 'Australia/Sydney');
    assert.equal(original.galleryEndAt.toISOString(), '2092-10-04T14:00:00.000Z');

    // Save again without a reload to exercise the new CSRF binding.
    await click('Edit setup');
    await page.locator('#bride-name').fill('Unsaved change');
    await click('Skip for now');
    await page.getByText('Jain Wedding', { exact: true }).click();
    await click('Continue to dashboard');
    await dashboard();
    const edited = await read();
    assert.equal(edited.tradition, 'JAIN');
    for (const key of [
      'couple',
      'weddingDate',
      'timeZone',
      'undecided',
      'galleryEndAt',
      'contactsEndAt',
    ]) {
      assert.deepEqual(edited[key], original[key]);
    }

    await page.setViewportSize({ width: 1280, height: 850 });
    await page.reload();
    await dashboard();
    await page.clock.setFixedTime(new Date('2092-04-05T02:00:00Z'));
    await click('Edit wedding details');
    await page.locator('#bride-name').fill('Updated');
    await click('Save changes');
    await page.locator('dialog').waitFor({ state: 'detached' });
    assert.equal((await read()).couple.brideName, 'Updated');

    await click('Edit setup');
    await page.locator('#wedding-date').fill('2092-04-04');
    await click('Continue');
    await page.locator('#date-error').waitFor();
    await page.locator('#wedding-date').fill('2092-04-05');
    await click('Continue');
    await click('Continue to dashboard');
    await dashboard();
    assert.equal((await read()).weddingDate, original.weddingDate);
  } finally {
    await browser?.close();
    const member = await members.findOne({ userId });
    if (member) await weddings.deleteOne({ _id: member.weddingId });
    await members.deleteMany({ userId });
    await db.collection('sessions').deleteMany({ userId });
    await users.deleteOne({ _id: userId });
    await db.close();
  }
});
