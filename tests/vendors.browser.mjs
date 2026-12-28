import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { connectMongoDB } from '../src/server/mongodb.ts';

import './register-hooks.mjs';
const { saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { resolveSession, startSession, sessionName } = await import('../src/server/auth/session.ts');
import { chromium } from 'playwright';
test('vendor search supports desktop and mobile without Places', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  assert.ok(!process.env.GOOGLE_PLACES_API_KEY);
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
    page.setDefaultTimeout(15000);
    const button = (name) => page.getByRole('button', { name, exact: true });

    await page.goto(origin + '/vendors');
    await page.getByText('Search for wedding vendors').waitFor();
    for (const [width, service] of [
      [1440, 'Photographers'],
      [390, 'Mehendi artists'],
    ]) {
      await page.setViewportSize({ width, height: 844 });
      await button(service).click();
      assert.equal(await page.getByRole('textbox', { name: 'Service' }).inputValue(), service);
      await page
        .getByRole('textbox', { name: 'City or locality' })

        .fill('Surat, Gujarat');
      await button('Search').click();
      await page.waitForURL((url) => url.searchParams.get('service') === service);
      await page.waitForFunction(
        () => document.querySelectorAll('form#vendor-search').length === 1,
      );
      const link = page.getByRole('link', { name: /Search on Google Maps/ });
      await page.waitForFunction(
        (term) =>
          Array.from(document.links).some(
            (a) => new URL(a.href).searchParams.get('query') === term + ' near Surat, Gujarat',
          ),
        service,
      );
      assert.equal(new URL(await link.getAttribute('href')).origin, 'https://www.google.com');
      assert.equal(
        await page
          .getByRole('textbox', { name: 'City or locality' })

          .inputValue(),
        'Surat, Gujarat',
      );
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      );
    }
    await context.clearCookies();
    await page.goto(origin + '/vendors');
    await page.waitForURL('**/login');
  } finally {
    await browser.close();
    const member = await db.collection('memberships').findOne({ userId });
    if (member) {
      for (const key of ['tasks', 'events', 'memberships'])
        await db.collection(key).deleteMany({ weddingId: member.weddingId });
      await db.collection('weddings').deleteOne({ _id: member.weddingId });
    }
    await db.collection('sessions').deleteMany({ userId });
    await db.collection('users').deleteOne({ _id: userId });
    await db.close();
  }
});
