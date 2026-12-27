import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { connectMongoDB } from '../src/server/mongodb.ts';

import './register-hooks.mjs';
const { saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { resolveSession, startSession, sessionName } = await import('../src/server/auth/session.ts');
import { chromium } from 'playwright';
test('invitations use saved families and preview only eligible recipients', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  const db = await connectMongoDB();
  const userId = new Types.ObjectId();
  const browser = await chromium.launch();
  try {
    await db.collection('users').insertOne({
      _id: userId,
      emailKey: randomUUID() + '@example.invalid',
      fullName: 'Test Owner',
      sessionVersion: 0,
      verifiedAt: new Date(),
    });
    const token = await startSession({
      userId: userId.toString(),
      sessionVersion: 0,
      localOnly: false,
    });
    const setup = await saveSetup(
      await resolveSession(token),
      {
        creator: 'BRIDE',
        tradition: 'Hindu',
        selection: { functions: ['Mehendi', 'Reception'], checklist: false },
        details: {
          bride: 'Riya',
          groom: 'Kabir',
          date: '2092-02-29',
          undecided: false,
          timeZone: 'Asia/Kolkata',
        },
      },
      null,
    );
    const origin = 'http://localhost:3000';
    const context = await browser.newContext({ viewport: { width: 1440, height: 920 } });
    await context.addCookies([
      {
        name: sessionName,
        value: setup.rotation.value,
        domain: 'localhost',
        path: '/',
        secure: true,
        httpOnly: true,
      },
    ]);
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const button = (name) => page.getByRole('button', { name, exact: true });
    await page.goto(origin + '/invitations');
    await page.getByText('Your guest list starts here.').waitFor();
    await button('+ Add guest family').click();
    await page.locator('dialog[open]').waitFor();
    await page.keyboard.press('Escape');
    const { weddingId } = await db.collection('memberships').findOne({ userId });
    const events = await db.collection('events').find({ weddingId }).toArray();
    assert.equal(events.length, 2);
    const longName = 'AA ' + 'Chandrasekhar'.repeat(8);
    const familyName = (i) => {
      if (!i) return longName;
      return i === 3 || i === 4 ? 'Shah family' : 'Family ' + i;
    };
    const functionsFor = (i) => {
      if (i === 3 || i === 5) return events.filter((event) => event.name === 'Mehendi');
      if (i === 4) return events.filter((event) => event.name === 'Reception');
      return events;
    };
    await db.collection('households').insertMany(
      Array.from({ length: 12 }, (_, i) => ({
        weddingId,
        contactName: familyName(i),
        nameKey: familyName(i).toLowerCase(),
        ...(i && { email: 'family' + i + '@example.invalid' }),
        ...(i === 2 && { email: 'test@-bad.example.invalid' }),
        rev: 0,
        inviteVersion: 1,
        cardStyle: i === 4 ? 'GENERAL' : 'NAMED',
        replies: functionsFor(i).map(({ _id, name }) => ({
          eventId: _id,
          answer: i && name === 'Reception' ? 'YES' : i === 1 ? 'NO' : 'PENDING',
          rev: 0,
        })),
        createdAt: new Date(),
        updatedAt: new Date(),
      })),
    );
    await page.reload();
    await button('+ Create invitation').waitFor();
    const label = page.locator('td label').getByText(longName, { exact: true });
    for (const [width, height] of [
      [1440, 900],
      [1280, 800],
      [768, 1024],
      [390, 844],
      [375, 812],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height });
      assert.ok(await label.evaluate((el) => el.scrollWidth <= el.clientWidth), String(width));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await button('Next').click();
    await page.getByText(/Page 2 of 2/).waitFor();
    await page.getByRole('searchbox').fill('family1@');
    const eventFilter = page.getByLabel('Filter by wedding function');
    const results = page.locator('tbody');
    await results.getByText('Mixed replies', { exact: true }).waitFor();
    await eventFilter.selectOption({ label: 'Reception' });
    await results.getByText('Attending', { exact: true }).waitFor();
    await eventFilter.selectOption({ label: 'Mehendi' });
    await results.getByText('Not attending', { exact: true }).waitFor();
    await eventFilter.selectOption('');
    await results.getByText('Mixed replies', { exact: true }).waitFor();
    await button('Actions for Family 1').click();
    await button('Preview invitation').click();
    await page.getByText('Dear Family 1,').waitFor();
    // Allow queueing against the real test database, but never dispatch from the dev server.
    let sends = 0;
    await page.route('**/api/v1/mail/*/next', (route) => {
      sends++;
      const campaignId = new URL(route.request().url()).pathname.split('/').at(-2);
      return route.fulfill({
        json: { data: { campaignId, status: 'Sent', sentAt: new Date().toISOString() } },
      });
    });
    await button('Confirm & send').click();
    await page.getByText(/Resend accepted this invitation/).waitFor();
    assert.ok(await button('Sent').isDisabled());
    assert.equal(sends, 1);
    await button('Back').click();
    await results.getByText('Sent', { exact: true }).waitFor();
    await page.getByRole('searchbox').fill('');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await button('+ Create invitation').click();
    await page.getByLabel('Select all eligible families').check();
    await page.getByText(/10 selected/).waitFor();
    await page.locator('tbody').getByText('Invalid email', { exact: true }).waitFor();
    await page.getByRole('checkbox', { name: longName }).check();
    await page.route('**/api/v1/invitations/preview', (route) => route.abort(), { times: 1 });
    await button('Continue to preview →').click();
    await button('Try again').click();
    await page.getByText('View excluded (1)').click();
    await page.getByText(/— Missing email/).waitFor();
    const selector = page.getByLabel('Recipient preview');
    assert.equal(await selector.locator('option').count(), 10);
    const card = page.getByRole('article', { name: 'Invitation email' });
    for (const [index, expected, excluded] of [
      [3, 'Mehendi', 'Reception'],
      [4, 'Reception', 'Mehendi'],
    ]) {
      await selector.selectOption({ label: `Shah family — family${index}@example.invalid` });
      const text = await card.innerText();
      assert.ok(text.includes(expected) && !text.includes(excluded));
      assert.ok(!text.includes('@'));
      assert.equal(text.includes('Dear Shah family,'), index === 3);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    for (const width of [320, 390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        String(width),
      );
    }
    await db
      .collection('households')
      .updateOne({ weddingId, nameKey: 'family 1' }, { $unset: { email: 1 } });
    await button('Confirm selection (10)').click();
    await page
      .getByRole('alert')
      .filter({ hasText: /details changed/ })
      .waitFor();
    await button('Confirm selection (9)').click();
    await page.getByText(/Selection confirmed for this review/).waitFor();
    assert.equal(await db.collection('accessGrants').countDocuments({ weddingId }), 0);
    await button('Back').click();
    await page.getByText(/11 selected/).waitFor();

    if (process.env.PREVIEW_ONLY === '1') return;

    // Trigger a server read failure on this fixture only, then repair it before retrying.
    const households = db.collection('households');
    const target = { weddingId, nameKey: 'family 1' };
    const { replies } = await households.findOne(target);
    await households.updateOne(target, { $set: { replies: null } });
    await page.reload();
    await button('Try again').waitFor();
    await households.updateOne(target, { $set: { replies } });
    await button('Try again').click();
    await button('+ Create invitation').waitFor();
    await label.waitFor();

    await button('Actions for ' + longName).click();
    assert.ok(await button('Create private link').isEnabled());
    await page.keyboard.press('Escape');
    await button('Actions for Family 5').click();
    await button('Create private link').click();
    await button('Done').click();
    await db
      .collection('events')
      .updateOne({ weddingId, name: 'Mehendi' }, { $set: { removedAt: new Date() } });
    await page.reload();
    await button('Actions for Family 5').click();
    assert.ok(await button('Replace private link').isDisabled());
    await page.keyboard.press('Escape');
    await page.getByRole('searchbox').fill('family3@');
    await button('Actions for Shah family').click();
    assert.ok(await button('Create private link').isDisabled());

    await page.goto(origin + '/guests');
    const familyRow = page
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { name: 'Family 5' }) });
    assert.ok(await familyRow.getByRole('button', { name: 'Replace link' }).isDisabled());
  } finally {
    await browser.close();
    const member = await db.collection('memberships').findOne({ userId });
    if (member) {
      for (const key of [
        'mailBatches',
        'tasks',
        'events',
        'households',
        'accessGrants',
        'memberships',
      ])
        await db.collection(key).deleteMany({ weddingId: member.weddingId });
      await db.collection('weddings').deleteOne({ _id: member.weddingId });
    }
    await db.collection('sessions').deleteMany({ userId });
    await db.collection('users').deleteOne({ _id: userId });
    await db.close();
  }
});
