import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import { connectMongoDB } from '../src/server/mongodb.ts';

import './register-hooks.mjs';
const { saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { resolveSession, startSession, sessionName } = await import('../src/server/auth/session.ts');
import { chromium } from 'playwright';
test('designer saves, previews, exports and publishes only the selected family functions', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  const db = await connectMongoDB();
  const userId = new Types.ObjectId();
  const browser = await chromium.launch();
  const ownerId = userId;
  const otherUserId = new Types.ObjectId();
  async function createWedding(userId) {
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
    return setup.rotation.value;
  }
  try {
    const owner = await createWedding(userId);
    const other = await createWedding(otherUserId);
    const origin = 'http://localhost:3000';
    const context = await browser.newContext({ viewport: { width: 1440, height: 920 } });
    await context.addCookies([
      {
        name: sessionName,
        value: owner,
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
    page.setDefaultTimeout(20000);
    const button = (name) => page.getByRole('button', { name, exact: true });

    const { replaceHouseholdLink } = await import('../src/modules/households/household.service.ts');
    const { PDFDocument } = await import('pdf-lib');
    const { readFile } = await import('node:fs/promises');
    const { weddingId } = await db.collection('memberships').findOne({ userId });
    const events = await db.collection('events').find({ weddingId }).toArray();
    const families = await db.collection('households').insertMany(
      ['NAMED', 'GENERAL'].map((cardStyle, i) => ({
        weddingId,
        contactName: i ? 'Other family' : 'Shah family',
        nameKey: i ? 'other family' : 'shah family',
        rev: 0,
        inviteVersion: 1,
        cardStyle,
        replies: events
          .filter((e) => e.name === (i ? 'Reception' : 'Mehendi'))
          .map((e) => ({ eventId: e._id, answer: 'PENDING', rev: 0 })),
        createdAt: new Date(),
        updatedAt: new Date(),
      })),
    );
    const { previewDesign } = await import('../src/modules/invitation-design/design.service.ts');
    const { defaultDesign } = await import('../src/modules/invitation-design/design.schema.ts');
    const foreign = await previewDesign(
      await resolveSession(other),
      String(families.insertedIds[0]),
      defaultDesign(),
    );
    assert.deepEqual(foreign, { ok: false, code: 'NOT_FOUND' });
    const link = await replaceHouseholdLink(
      await resolveSession(owner),
      String(families.insertedIds[0]),
      origin,
    );
    assert.ok(link.ok);
    const fits = async () =>
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(origin + '/invitations');
    await page.getByRole('link', { name: 'Design invitation' }).click();
    await page.locator('canvas').first().waitFor();
    await fits();
    await page.getByRole('button', { name: /Garden Bloom/ }).click();

    await button('Continue →').click();
    await page.getByLabel('Invitation message').fill('Together in celebration');
    await button('Save draft').click();
    await page.getByText(/Only your planning team/).waitFor();
    await page.reload();
    assert.equal(
      await page.getByLabel('Invitation message').inputValue(),
      'Together in celebration',
    );
    const stale = await context.newPage();
    await stale.goto(origin + '/invitations/designer');
    await stale.getByLabel('Invitation message').waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await fits();
    await page.locator('main canvas').first().waitFor();
    await page.getByLabel('Invitation message').fill('Our story\n'.repeat(22));
    await button('Preview').click();
    const picker = page.getByRole('combobox', { name: /Previewing for household/ });
    await picker.selectOption(String(families.insertedIds[0]));
    await page.getByText('Dear Shah family,').waitFor({ state: 'attached' });
    await page.locator('canvas').first().waitFor();
    await fits();
    for (const format of ['PNG', 'PDF']) {
      const [file] = await Promise.all([
        page.waitForEvent('download'),
        button('Export ' + format).click(),
      ]);
      const bytes = await readFile(await file.path());
      if (format === 'PDF') assert.ok((await PDFDocument.load(bytes)).getPageCount() > 1);
      else assert.equal(bytes.readUInt32BE(16), 1560);
    }
    await picker.selectOption(String(families.insertedIds[1]));
    await page.locator('main canvas').first().waitFor();
    assert.equal(await page.getByText('Dear Other family,').count(), 0);
    await button('Back to editor').click();
    await page.getByLabel('Invitation message').fill('Together in celebration');
    await button('Publish').click();
    await button('Publish invitation').click();
    await page.getByText(/Published. Guests/).waitFor();
    await stale.getByLabel('Invitation message').fill('Stale edit');
    await stale.getByRole('button', { name: 'Save draft', exact: true }).click();
    await stale.getByText(/Another editor saved/).waitFor();
    await stale.close();
    await page.getByLabel('Invitation message').fill('Private draft');
    await button('Save draft').click();
    await page.getByText(/Only your planning team/).waitFor();
    await context.clearCookies();
    await page.goto(origin + '/invite' + new URL(link.data.inviteUrl).hash);
    await page.locator('header canvas').first().waitFor();
    await fits();
    const content = await page.locator('main').textContent();
    assert.ok(content.includes('Together in celebration') && content.includes('Mehendi'));
    assert.ok(!content.includes('Reception') && !content.includes('Private draft'));
    await page.getByRole('button', { name: 'Attending', exact: true }).click();
    await page.getByText('Reply saved.').waitFor();
  } finally {
    await browser.close();
    for (const userId of [ownerId, otherUserId]) {
      const member = await db.collection('memberships').findOne({ userId });
      if (member) {
        const ids = await db
          .collection('accessGrants')
          .distinct('_id', { weddingId: member.weddingId });
        await db.collection('sessions').deleteMany({ grantId: { $in: ids } });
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
    }
    await db.close();
  }
});
