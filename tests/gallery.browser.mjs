import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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

async function makeRealJpegWithGps(marker = 'GPS-23.0225-AHMEDABAD') {
  const realJpeg = await sharp({
    create: { width: 800, height: 600, channels: 3, background: { r: 21, g: 94, b: 74 } },
  })
    .jpeg({ quality: 85 })
    .toBuffer();
  const payload = Buffer.from(`Exif\0\0${marker}`, 'ascii');
  const app1 = Buffer.alloc(4 + payload.length);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1.writeUInt16BE(2 + payload.length, 2);
  payload.copy(app1, 4);
  return Buffer.concat([realJpeg.subarray(0, 2), app1, realJpeg.subarray(2)]);
}

function allowRequest(urlStr, origin) {
  if (urlStr.startsWith('data:') || urlStr.startsWith('blob:')) return true;
  const u = new URL(urlStr);
  return u.origin === origin || u.hostname.endsWith('.backblazeb2.com');
}

test('G3 gallery browser flow: team upload, B2 storage, GPS strip, share link, guest view/upload, moderation, revoke, cleanup', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  const mode = photoStorageMode();
  const storage = getPhotoStorage();
  const db = await connectMongoDB();
  const userId = new Types.ObjectId();
  let weddingId = null;
  const browser = await chromium.launch();

  try {
    const samplePhoto = await makeRealJpegWithGps('GPS-PRIVATE-23.0225');

    await db.collection('users').insertOne({
      _id: userId,
      emailKey: randomUUID() + '@example.invalid',
      fullName: 'Gallery Test Owner',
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
          bride: 'Ananya',
          groom: 'Rohan',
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

    const origin = 'http://localhost:3000';
    const teamContext = await browser.newContext({ viewport: { width: 1440, height: 920 } });
    await teamContext.addCookies([
      {
        name: sessionName,
        value: setup.rotation.value,
        domain: 'localhost',
        path: '/',
        secure: true,
        httpOnly: true,
      },
    ]);
    await teamContext.route('**/*', (route) =>
      allowRequest(route.request().url(), origin) ? route.continue() : route.abort(),
    );

    const page = await teamContext.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    // 1. Desktop /gallery dashboard reflects both events and expiry date.
    await page.goto(origin + '/gallery');
    await page.getByRole('heading', { name: 'Photo Gallery' }).waitFor();
    await page.getByRole('heading', { name: 'Mehendi' }).waitFor();
    await page.getByRole('heading', { name: 'Reception' }).waitFor();
    await page.getByText('Gallery access closes on').waitFor();

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(desktopOverflow, false, 'Desktop /gallery should not overflow horizontally');

    // 2. Team uploads a real 800x600 JPEG with GPS EXIF into Mehendi.
    await page.getByRole('button', { name: /Upload photos/i }).click();
    const uploadDialog = page.locator('dialog[open]');
    await uploadDialog.waitFor();
    await uploadDialog.getByLabel('Uploading to album').selectOption(mehendi._id.toString());
    await uploadDialog.locator('input[type="file"]').setInputFiles({
      name: 'mehendi-team.jpg',
      mimeType: 'image/jpeg',
      buffer: samplePhoto,
    });
    await uploadDialog.getByRole('button', { name: /Upload 1 photo/i }).click();
    await uploadDialog.getByText('1 photo published to the album.').waitFor();
    await uploadDialog.getByRole('button', { name: 'Close', exact: true }).first().click();

    // Verify stored object in live Backblaze B2 (or mock if unconfigured): stripped GPS + WebP thumbnail.
    const storedPhotos = await db.collection('photos').find({ weddingId }).toArray();
    assert.equal(storedPhotos.length, 1);
    assert.ok(storedPhotos[0].thumbKey.endsWith('.webp'), 'Expected resized .webp thumbnail');
    if (mode === 's3' && storage) {
      const cleanObj = await storage.getObjectBytes(storedPhotos[0].imageKey, 5 * 1024 * 1024);
      const thumbObj = await storage.getObjectBytes(storedPhotos[0].thumbKey, 5 * 1024 * 1024);
      assert.ok(cleanObj && cleanObj.length > 0, 'Live B2 image object missing');
      assert.ok(thumbObj && thumbObj.length > 0, 'Live B2 thumbnail object missing');
      assert.equal(
        cleanObj.includes(Buffer.from('GPS-PRIVATE-23.0225')),
        false,
        'EXIF GPS marker must be stripped before storing in Backblaze B2',
      );
      const thumbMeta = await sharp(thumbObj).metadata();
      assert.equal(thumbMeta.format, 'webp');
      assert.ok((thumbMeta.width ?? 9999) <= 480, 'Thumbnail must be resized to <= 480px');
      console.log(
        `VERIFIED live Backblaze B2: clean=${cleanObj.length}B (GPS stripped), thumb=${thumbObj.length}B (${thumbMeta.width}x${thumbMeta.height} webp)`,
      );
    }

    // 3. Open Mehendi album, confirm real signed image renders in browser, and open lightbox.
    await page
      .getByRole('link', { name: /Mehendi/i })
      .first()
      .click();
    await page.waitForURL(new RegExp(`/gallery/${mehendi._id.toString()}`));
    const albumImg = page.getByRole('img', { name: 'Mehendi photo 1' });
    await albumImg.waitFor();
    await page.waitForFunction(
      () => {
        const img = document.querySelector('img[alt="Mehendi photo 1"]');
        return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
      },
      { timeout: 15000 },
    );
    await page.getByRole('button', { name: 'Open Mehendi photo 1' }).click();
    const viewer = page.locator('dialog[open]');
    await viewer.waitFor();
    await viewer.getByText('1 of 1').waitFor();
    await page.keyboard.press('Escape');

    // 4. Mobile 390px overflow check on album detail.
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(mobileOverflow, false, 'Mobile album page should not overflow horizontally');
    await page.setViewportSize({ width: 1440, height: 920 });

    // 5. Return to /gallery and create a gallery-only share link with upload allowed.
    await page.goto(origin + '/gallery');
    await page.getByRole('button', { name: 'Share gallery' }).click();
    const shareDialog = page.locator('dialog[open]');
    await shareDialog.waitFor();
    await shareDialog.getByLabel(/Allow guests to upload photos/i).check();
    await shareDialog.getByRole('button', { name: 'Generate private link' }).click();
    await shareDialog.getByText('Private gallery link created').waitFor();
    const shareUrl = await shareDialog.locator('input[readonly]').inputValue();
    assert.match(shareUrl, /\/gallery#token=/);
    const localShareUrl = shareUrl.replace(/^https?:\/\/[^/]+/, origin);
    await shareDialog.getByRole('button', { name: 'Close', exact: true }).click();

    // 6. Guest context (signed out) opens share link, sees real B2 image & no team nav.
    const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await guestContext.route('**/*', (route) =>
      allowRequest(route.request().url(), origin) ? route.continue() : route.abort(),
    );
    const guestPage = await guestContext.newPage();
    guestPage.setDefaultTimeout(15000);
    await guestPage.goto(localShareUrl);
    await guestPage.getByText('Shared Wedding Gallery').waitFor();
    await guestPage.getByText('Ananya & Rohan').waitFor();
    assert.equal(await guestPage.getByText('Expenses').count(), 0);
    assert.equal(await guestPage.getByText('Guest Management').count(), 0);
    assert.equal(await guestPage.getByText('Team Members').count(), 0);

    await guestPage.getByRole('tab', { name: /Mehendi \(1\)/ }).waitFor();
    await guestPage.getByRole('tab', { name: /Reception \(0\)/ }).click();
    await guestPage.getByText('No published photos in Reception yet').waitFor();

    // Guest uploads a photo into Mehendi -> pending review confirmation.
    await guestPage.getByRole('button', { name: '+ Add photos' }).click();
    const guestUpload = guestPage.locator('dialog[open]');
    await guestUpload.waitFor();
    await guestUpload.getByLabel('Uploading to album').selectOption(mehendi._id.toString());
    await guestUpload.locator('input[type="file"]').setInputFiles({
      name: 'mehendi-guest.jpg',
      mimeType: 'image/jpeg',
      buffer: samplePhoto,
    });
    await guestUpload.getByRole('button', { name: /Upload 1 photo/i }).click();
    await guestUpload.getByText(/waiting for family review/i).waitFor();
    await guestUpload.getByRole('button', { name: 'Close', exact: true }).first().click();

    await guestPage.reload();
    await guestPage.getByRole('tab', { name: /Mehendi \(1\)/ }).waitFor();

    // 7. Team opens moderation queue and approves the guest photo.
    await page.goto(origin + '/gallery/moderation');
    await page.getByRole('heading', { name: 'Photo Moderation' }).waitFor();
    await page.getByRole('button', { name: 'Approve & publish' }).click();
    await page.getByText(/Approved and published to Mehendi/i).waitFor();
    await page.getByText('All caught up').waitFor();

    await guestPage.reload();
    await guestPage.getByRole('tab', { name: /Mehendi \(2\)/ }).waitFor();

    // 8. Team revokes the share link -> guest access denied immediately.
    await page.goto(origin + '/gallery');
    await page.getByRole('button', { name: 'Share gallery' }).click();
    const revokeDialog = page.locator('dialog[open]');
    await revokeDialog.getByRole('button', { name: 'Revoke' }).click();
    await revokeDialog.getByText('Revoked', { exact: true }).waitFor();

    await guestPage.reload();
    await guestPage.getByText(/expired or been revoked/i).waitFor();

    assert.deepEqual(errors, [], `Unexpected browser errors: ${errors.join('; ')}`);
    await guestContext.close();
    await teamContext.close();
  } finally {
    await browser.close();
    if (weddingId) {
      const photos = await db.collection('photos').find({ weddingId }).toArray();
      if (storage) {
        for (const p of photos) {
          for (const key of [p.stagingKey, p.imageKey, p.thumbKey]) {
            if (key) await storage.deleteObject(key).catch(() => false);
          }
        }
      }
      await Promise.all([
        db.collection('photos').deleteMany({ weddingId }),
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
