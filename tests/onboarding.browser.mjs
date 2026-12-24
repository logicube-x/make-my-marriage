import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { chromium } from 'playwright';
import { connectMongoDB } from '../src/server/mongodb.ts';
import './register-hooks.mjs';

const { sessionName, startSession } = await import('../src/server/auth/session.ts');
const origin = 'http://localhost:3000';

test('verified setup reviews templates, retries, rotates the cookie and updates the countdown', async () => {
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
    // Start two minutes before midnight in Sydney, regardless of the browser's zone.
    await page.clock.install({ time: new Date('2092-04-04T12:58:00Z') });
    const banner = page.getByRole('region', { name: 'Wedding countdown' });
    const countdown = banner.getByRole('timer');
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
    for (const [name, count, width, example] of [
      ['Hindu', 6, 1280, 'Haldi'],
      ['Muslim', 5, 390, 'Nikah'],
      ['Christian', 5, 768, 'Bridal Shower'],
      ['Jain', 5, 320, 'Lagna Lekhan'],
    ]) {
      await page.setViewportSize({ width, height: 844 });
      await page.getByText(name + ' Wedding', { exact: true }).click();
      await click('Review suggestions');
      await page.getByText(count + ' of ' + count + ' selected', { exact: true }).waitFor();
      await page.getByText(example, { exact: true }).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await click('Change tradition');
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByText('Sikh Wedding', { exact: true }).click();
    await click('Review suggestions');
    await click('Deselect all');
    await page.getByText('0 of 5 selected').waitFor();
    await click('Select all');
    await page.getByText('Roka', { exact: true }).click();
    await click('Add another function');
    await page.locator('#custom-function').fill(' roka ');
    await click('Add');
    await page.locator('#function-error').waitFor();
    await page.locator('#custom-function').fill('Welcome dinner');
    await click('Add');
    await page.getByText('Preview suggested tasks', { exact: true }).click();
    await page.getByText('Confirm Gurdwara availability').waitFor();
    await page.getByRole('switch').click();
    await click('Back');
    await click('Review suggestions');
    await page.getByText('5 of 6 selected').waitFor();
    assert.equal(await page.getByRole('switch').isChecked(), false);
    await page.route('**/onboarding', (route) => route.abort(), { times: 1 });
    await click('Create my wedding plan');
    await page.locator('main [role="alert"]').waitFor();
    await click('Retry');
    await dashboard();
    await page.getByText(/Saved plan · 5 functions · 0 tasks/).click();
    const summary = await page.locator('details[open]').innerText();
    assert.match(summary, /Welcome dinner/);
    assert.doesNotMatch(summary, /Roka/);
    await countdown.getByText('Seconds').waitFor();
    const before = await countdown.innerText();
    await page.clock.fastForward(1000);
    await page.waitForFunction(
      (previous) => document.querySelector('[role=timer]')?.innerText !== previous,
      before,
    );
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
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

    assert.equal(await db.collection('events').countDocuments({ weddingId }), 5);
    assert.equal(await db.collection('tasks').countDocuments({ weddingId }), 0);
    await page.reload();
    await dashboard();
    await page.getByText(/Saved plan · 5 functions · 0 tasks/).click();
    await page.getByText(/Welcome dinner/).waitFor();
    await click('Change template');
    await click('Review suggestions');
    await page.getByText('5 of 6 selected').waitFor();
    assert.equal(await page.getByRole('switch').isChecked(), false);
    await click('Create my wedding plan');
    await dashboard();
    assert.equal(await db.collection('events').countDocuments({ weddingId }), 5);

    await click('Edit setup');
    await page.locator('#bride-name').fill('Unsaved change');
    await click('Skip for now');
    await page.getByText('Jain Wedding', { exact: true }).click();
    await click('Review suggestions');
    await click('Create my wedding plan');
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
    await page.getByText(/Saved plan · 8 functions · 7 tasks/).waitFor();
    await countdown.getByText('Seconds').waitFor();
    await page.getByText(/Saved plan · 8 functions · 7 tasks/).click();
    assert.equal(await page.locator('details time[datetime="2092-03-29"]').count(), 7);
    await page.getByText('Welcome dinner', { exact: true }).waitFor();
    await page.clock.fastForward(2 * 60_000);
    await banner.getByText('Wedding today').waitFor();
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
    await click('Review suggestions');
    await click('Create my wedding plan');
    await dashboard();
    assert.equal((await read()).weddingDate, original.weddingDate);
    await page.clock.fastForward(26 * 60 * 60_000);
    await banner.getByText('Celebration complete').waitFor();

    await click('Edit wedding date');
    await page.locator('#date-undecided').check();
    await click('Save changes');
    await banner.getByText('Date to be confirmed').waitFor();
    assert.equal(await countdown.count(), 0);
    await click('Set wedding date');
    await page.locator('#date-undecided').uncheck();
    await page.locator('#wedding-date').fill('2092-04-08');
    await click('Save changes');
    await countdown.getByText('Seconds').waitFor();
    assert.match(await countdown.innerText(), /^01\s+Days/);
    assert.equal((await read()).tradition, 'JAIN');
    await click('Change template');
    await click('Review suggestions');
    await click('Skip template');
    await dashboard();
    await page.getByText(/Saved plan · 8 functions · 7 tasks/).waitFor();
    assert.equal((await read()).tradition, undefined);

    const signOut = page.getByRole('button', { name: 'Sign out', exact: true });
    assert.ok(await signOut.isVisible());
    await page.route('**/api/v1/auth/logout', (route) => route.abort(), { times: 1 });
    await signOut.click();
    await page.getByText('Sign-out failed. Please retry.').waitFor();
    await page.setViewportSize({ width: 320, height: 800 });
    assert.ok(await signOut.isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await signOut.click();
    await page.waitForURL(origin + '/');
    assert.equal(
      (await context.cookies()).some((item) => item.name === sessionName),
      false,
    );
    const revoked = await fetch(origin + '/api/v1/auth/me', {
      headers: { cookie: sessionName + '=' + cookie.value },
    });
    assert.equal(revoked.status, 401);
    await page.goto(origin + '/onboarding');
    await page.waitForURL(origin + '/login');
  } finally {
    await browser?.close();
    const member = await members.findOne({ userId });
    if (member) {
      await db.collection('events').deleteMany({ weddingId: member.weddingId });
      await db.collection('tasks').deleteMany({ weddingId: member.weddingId });
      await weddings.deleteOne({ _id: member.weddingId });
    }
    await members.deleteMany({ userId });
    await db.collection('sessions').deleteMany({ userId });
    await users.deleteOne({ _id: userId });
    await db.close();
  }
});
