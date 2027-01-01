import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import test from 'node:test';
import { Types } from 'mongoose';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { connectMongoDB } from '../src/server/mongodb.ts';

import './register-hooks.mjs';
const { saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { resolveSession, startSession, sessionName } = await import('../src/server/auth/session.ts');
const { getPhotoStorage, photoStorageMode } =
  await import('../src/server/integrations/r2/storage.ts');

async function makeTestJpeg() {
  return sharp({
    create: { width: 800, height: 600, channels: 3, background: { r: 24, g: 63, b: 52 } },
  })
    .jpeg({ quality: 82 })
    .toBuffer();
}

function allowRequest(urlStr, origin) {
  if (urlStr.startsWith('data:') || urlStr.startsWith('blob:')) return true;
  const u = new URL(urlStr);
  return u.origin === origin || u.hostname.endsWith('.backblazeb2.com');
}

test('launch polish E2E: hero photo picker, WhatsApp share, QR code card PNG, guest & expense CSV exports', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  const mode = photoStorageMode();
  const storage = getPhotoStorage();
  const db = await connectMongoDB();
  const userId = new Types.ObjectId();
  let weddingId = null;
  let uploadedImageKey = null;
  let uploadedThumbKey = null;
  const browser = await chromium.launch();

  try {
    const sampleJpeg = await makeTestJpeg();
    await db.collection('users').insertOne({
      _id: userId,
      emailKey: `polish-${randomUUID()}@example.invalid`,
      fullName: 'Polish QA Owner',
      sessionVersion: 0,
      verifiedAt: new Date(),
    });
    const rawSession = await startSession({
      userId: userId.toString(),
      sessionVersion: 0,
      localOnly: false,
    });
    const setup = await saveSetup(
      await resolveSession(rawSession),
      {
        creator: 'BRIDE',
        tradition: 'Hindu',
        selection: { functions: ['Mehendi', 'Reception'], checklist: false },
        details: {
          bride: 'Kavya',
          groom: 'Siddharth',
          date: '2092-02-29',
          undecided: false,
          timeZone: 'Asia/Kolkata',
        },
      },
      null,
    );
    const membership = await db.collection('memberships').findOne({ userId });
    weddingId = membership.weddingId;
    const events = await db.collection('events').find({ weddingId }).toArray();
    const mehendi = events.find((e) => e.name === 'Mehendi');
    const reception = events.find((e) => e.name === 'Reception');
    assert.ok(mehendi && reception);

    // Seed 1 approved gallery photo directly into storage + Atlas.
    const photoUuid = randomUUID();
    const ext = 'jpg';
    uploadedImageKey = `img/${weddingId.toString()}/${mehendi._id.toString()}/${photoUuid}.${ext}`;
    uploadedThumbKey = `thumb/${weddingId.toString()}/${mehendi._id.toString()}/${photoUuid}.webp`;
    const thumbBuf = await sharp(sampleJpeg)
      .resize({ width: 480, height: 480, fit: 'inside' })
      .webp({ quality: 78 })
      .toBuffer();
    assert.ok(storage, 'Expected storage adapter (s3 or mock)');
    await storage.putObjectBytes(uploadedImageKey, sampleJpeg, 'image/jpeg');
    await storage.putObjectBytes(uploadedThumbKey, thumbBuf, 'image/webp');
    await db.collection('photos').insertOne({
      weddingId,
      eventId: mehendi._id,
      uploadId: randomUUID(),
      memberId: membership._id,
      declaredMediaType: 'image/jpeg',
      mediaType: 'image/jpeg',
      bytes: sampleJpeg.length,
      width: 800,
      height: 600,
      imageKey: uploadedImageKey,
      thumbKey: uploadedThumbKey,
      status: 'APPROVED',
      submittedAt: new Date(),
      reviewedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Seed 1 household with a formula-like name to verify CSV injection neutralization!
    const householdId = new Types.ObjectId();
    await db.collection('households').insertOne({
      _id: householdId,
      weddingId,
      contactName: '=SUM(1,2) Sharma Family',
      nameKey: '=sum(1,2) sharma family',
      email: 'sharma@example.invalid',
      rev: 0,
      inviteVersion: 1,
      cardStyle: 'NAMED',
      replies: [
        { eventId: mehendi._id, answer: 'YES', rev: 1, answeredAt: new Date() },
        { eventId: reception._id, answer: 'PENDING', rev: 0 },
      ],
    });

    // Seed 1 expense record (₹12,500.50 = 1250050 paise).
    await db.collection('expenses').insertOne({
      weddingId,
      description: 'Mehendi decor advance',
      amountPaise: 1250050,
      payerName: 'Kavya',
      method: 'UPI',
      paidAt: new Date('2027-01-01T10:00:00.000Z'),
      requestId: randomUUID(),
      rev: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const origin = 'http://localhost:3000';
    const context = await browser.newContext({
      viewport: { width: 1440, height: 920 },
      acceptDownloads: true,
    });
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
      allowRequest(route.request().url(), origin) ? route.continue() : route.abort(),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    // --- 1. Website Hero Photo Picker ---
    await page.goto(origin + '/website');
    await page.getByRole('heading', { name: 'Wedding Website' }).waitFor();
    const heroBtn = page.getByRole('button', { name: 'Select Mehendi photo as hero' });
    await heroBtn.waitFor();
    await heroBtn.click();
    assert.equal(await heroBtn.getAttribute('aria-pressed'), 'true');
    await page.getByRole('img', { name: 'Selected wedding hero' }).waitFor();
    await page.getByRole('button', { name: 'Publish website' }).click();
    await page
      .getByText(/published/i)
      .first()
      .waitFor();
    await page.reload();
    await page.getByRole('img', { name: 'Selected wedding hero' }).waitFor();
    await page.waitForFunction(
      () => {
        const img = document.querySelector('img[alt="Selected wedding hero"]');
        return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
      },
      { timeout: 15000 },
    );
    console.log(`PASS 1/4 Website Hero Photo Picker (mode=${mode}, persisted & rendered)`);

    // --- 2 & 3. WhatsApp share + client-side QR code PNG in Gallery Share Drawer ---
    await page.goto(origin + '/gallery');
    await page.getByRole('button', { name: 'Share gallery' }).click();
    const shareDialog = page.locator('dialog[open]');
    await shareDialog.waitFor();
    await shareDialog.getByRole('button', { name: 'Generate private link' }).click();
    await shareDialog.getByText('Private gallery link created').waitFor();
    const waHref = await shareDialog.getByRole('link', { name: /WhatsApp/i }).getAttribute('href');
    assert.ok(waHref && waHref.startsWith('https://wa.me/?text='), 'Invalid WhatsApp share href');

    await shareDialog.getByRole('button', { name: /QR code/i }).click();
    await shareDialog.getByRole('img', { name: 'Wedding Photo Gallery QR code' }).waitFor();
    const [qrDownload] = await Promise.all([
      page.waitForEvent('download'),
      shareDialog.getByRole('button', { name: 'Download printable QR card' }).click(),
    ]);
    assert.match(qrDownload.suggestedFilename(), /-qr\.png$/);
    const qrPath = await qrDownload.path();
    assert.ok(qrPath);
    const qrBytes = await fs.readFile(qrPath);
    assert.ok(
      qrBytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
      'QR download is not a valid PNG',
    );
    assert.ok(qrBytes.length > 5000, 'QR PNG unexpectedly tiny');
    console.log(`PASS 2/4 WhatsApp share & printable QR card PNG (${qrBytes.length} bytes)`);

    // --- 4a. Guests CSV export (with formula-injection check) ---
    await page.goto(origin + '/guests');
    await page.getByRole('heading', { name: 'Invited families' }).waitFor();
    const [guestsCsvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Export CSV/i }).click(),
    ]);
    assert.match(guestsCsvDownload.suggestedFilename(), /guests-rsvp\.csv$/);
    const guestsCsvText = await fs.readFile(await guestsCsvDownload.path(), 'utf8');
    assert.ok(guestsCsvText.startsWith('\uFEFF'), 'Guests CSV missing UTF-8 BOM');
    assert.ok(
      guestsCsvText.includes("'=SUM(1,2) Sharma Family"),
      'Guests CSV did not neutralize formula',
    );
    assert.ok(guestsCsvText.includes('Attending'), 'Guests CSV missing event RSVP status');
    console.log('PASS 3/4 Guests CSV export (UTF-8 BOM + formula safe + per-event RSVPs)');

    // --- 4b. Expenses CSV export (INR amounts + total row) ---
    await page.goto(origin + '/expenses');
    await page.getByRole('heading', { name: 'Expenses' }).first().waitFor();
    const [expensesCsvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Export CSV/i }).click(),
    ]);
    assert.match(expensesCsvDownload.suggestedFilename(), /expenses\.csv$/);
    const expensesCsvText = await fs.readFile(await expensesCsvDownload.path(), 'utf8');
    assert.ok(expensesCsvText.startsWith('\uFEFF'), 'Expenses CSV missing UTF-8 BOM');
    assert.ok(expensesCsvText.includes('Mehendi decor advance'));
    assert.ok(expensesCsvText.includes('Kavya'));
    assert.ok(expensesCsvText.includes('12500.50'));
    assert.ok(expensesCsvText.includes('Total shown'));
    console.log('PASS 4/4 Expenses CSV export (UTF-8 BOM + INR amounts + total row)');

    // Also verify WhatsApp + QR appear in /live-streaming link dialog
    await page.goto(origin + '/live-streaming');
    await page.getByRole('heading', { name: 'Live Streaming' }).waitFor();
    await page.getByRole('button', { name: /Create stream link/i }).click();
    const streamDialog = page.locator('dialog[open]');
    await streamDialog.waitFor();
    const streamWa = await streamDialog
      .getByRole('link', { name: /WhatsApp/i })
      .getAttribute('href');
    assert.ok(streamWa && streamWa.startsWith('https://wa.me/?text='));
    await streamDialog.getByRole('button', { name: /QR code/i }).click();
    await streamDialog.getByRole('img', { name: 'Watch Wedding Live QR code' }).waitFor();
    console.log('PASS Bonus: Live streaming WhatsApp + QR dialog verified');

    assert.deepEqual(errors, [], `Unexpected browser errors: ${errors.join('; ')}`);
    await context.close();
  } finally {
    await browser.close();
    if (storage) {
      if (uploadedImageKey) await storage.deleteObject(uploadedImageKey).catch(() => false);
      if (uploadedThumbKey) await storage.deleteObject(uploadedThumbKey).catch(() => false);
    }
    if (weddingId) {
      await Promise.all([
        db.collection('photos').deleteMany({ weddingId }),
        db.collection('expenses').deleteMany({ weddingId }),
        db.collection('households').deleteMany({ weddingId }),
        db.collection('accessGrants').deleteMany({ weddingId }),
        db.collection('events').deleteMany({ weddingId }),
        db.collection('tasks').deleteMany({ weddingId }),
        db.collection('memberships').deleteMany({ weddingId }),
        db.collection('weddings').deleteOne({ _id: weddingId }),
      ]);
    }
    await db.collection('sessions').deleteMany({ userId });
    await db.collection('users').deleteOne({ _id: userId });
    await db.client.close();
  }
});
