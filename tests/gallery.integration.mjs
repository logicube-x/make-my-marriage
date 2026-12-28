import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Types } from 'mongoose';
import sharp from 'sharp';
import { connectMongoDB } from '../src/server/mongodb.ts';
import './register-hooks.mjs';

const { saveSetup } = await import('../src/modules/onboarding/onboarding.service.ts');
const { resolveSession, startSession } = await import('../src/server/auth/session.ts');
const {
  cleanupExpiredPhotos,
  completePhotoUpload,
  createGalleryLink,
  getPhotoSignedUrl,
  listAlbumPhotos,
  listAlbums,
  listModerationPhotos,
  preparePhotoUpload,
  removePhoto,
  reviewPhoto,
  revokeGalleryLink,
  verifyGalleryLinkToken,
} = await import('../src/modules/gallery/photo.service.ts');
const { clearMockStorage, createMockStorage, setMockDeleteFailure } =
  await import('../src/server/integrations/r2/storage.ts');

async function sampleJpeg(marker = 'GPS-23.0225') {
  const realJpeg = await sharp({
    create: { width: 120, height: 80, channels: 3, background: { r: 22, g: 82, b: 68 } },
  })
    .jpeg({ quality: 80 })
    .toBuffer();
  // Inject a synthetic APP1 EXIF/GPS segment immediately after SOI so sanitization is verified end-to-end.
  const payload = Buffer.from(`Exif\0\0${marker}`, 'ascii');
  const app1 = Buffer.alloc(4 + payload.length);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1.writeUInt16BE(2 + payload.length, 2);
  payload.copy(app1, 4);
  return Buffer.concat([realJpeg.subarray(0, 2), app1, realJpeg.subarray(2)]);
}

async function putStagedBytes(storage, putUrl, bytes, contentType) {
  const key = decodeURIComponent(putUrl.split('/upload/')[1].split('?')[0]);
  await storage.putObjectBytes(key, bytes, contentType);
  return key;
}

test('G3 photo gallery covers all 10 acceptance criteria: moderation, isolation, retries, concurrency, expiry and cleanup', async () => {
  assert.match(process.env.MONGODB_DB_NAME ?? '', /dev|local|test/i);
  clearMockStorage();
  const storage = createMockStorage();

  const db = await connectMongoDB();
  const userIds = [new Types.ObjectId(), new Types.ObjectId()];
  const weddingIds = [];

  try {
    const accounts = [];
    for (const userId of userIds) {
      await db.collection('users').insertOne({
        _id: userId,
        emailKey: `g3-${randomUUID()}@example.invalid`,
        fullName: 'G3 Admin',
        sessionVersion: 0,
        verifiedAt: new Date(),
      });
      const raw = await startSession({
        userId: String(userId),
        sessionVersion: 0,
        localOnly: false,
      });
      const setup = await saveSetup(
        await resolveSession(raw),
        {
          creator: 'RELATIVE',
          tradition: 'Hindu',
          selection: { functions: ['Mehendi', 'Reception'], checklist: false },
          details: {
            bride: 'Meera',
            groom: 'Aarav',
            date: '2092-02-29',
            undecided: false,
            timeZone: 'Asia/Kolkata',
          },
        },
        null,
      );
      const session = await resolveSession(setup.rotation.value);
      accounts.push(session);
      weddingIds.push(new Types.ObjectId(session.membership.weddingId));
    }

    const [adminA, adminB] = accounts;
    const weddingA = weddingIds[0];
    const mehendi = await db.collection('events').findOne({ weddingId: weddingA, name: 'Mehendi' });
    const reception = await db
      .collection('events')
      .findOne({ weddingId: weddingA, name: 'Reception' });
    const mehendiId = String(mehendi._id);
    const receptionId = String(reception._id);

    // Create a gallery link WITH upload permission and a read-only gallery link.
    const future = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const uploadLinkRes = await createGalleryLink(
      adminA,
      { expiresAt: future, allowUpload: true },
      'http://localhost:3000',
    );
    assert.ok(uploadLinkRes.ok);
    const uploadToken = uploadLinkRes.data.url.split('#token=')[1];
    const verifiedUploadGrant = await verifyGalleryLinkToken(uploadToken);
    assert.ok(verifiedUploadGrant.ok);
    const guestUploader = { scope: 'GUEST', grant: verifiedUploadGrant.data };

    const viewLinkRes = await createGalleryLink(
      adminA,
      { expiresAt: future, allowUpload: false },
      'http://localhost:3000',
    );
    assert.ok(viewLinkRes.ok);
    const viewToken = viewLinkRes.data.url.split('#token=')[1];
    const verifiedViewGrant = await verifyGalleryLinkToken(viewToken);
    assert.ok(verifiedViewGrant.ok);
    const guestViewer = { scope: 'GUEST', grant: verifiedViewGrant.data };

    // Read-only gallery link cannot upload.
    const forbiddenUpload = await preparePhotoUpload(
      guestViewer,
      { uploadId: randomUUID(), eventId: mehendiId, contentType: 'image/jpeg' },
      storage,
    );
    assert.equal(forbiddenUpload.ok, false);
    assert.equal(forbiddenUpload.status, 403);

    // 1 & 2. Guest uploads two Mehendi photos; both enter PENDING review.
    const up1Id = randomUUID();
    const up2Id = randomUUID();
    const prep1 = await preparePhotoUpload(
      guestUploader,
      { uploadId: up1Id, eventId: mehendiId, contentType: 'image/jpeg', bytes: 200 },
      storage,
    );
    const prep2 = await preparePhotoUpload(
      guestUploader,
      { uploadId: up2Id, eventId: mehendiId, contentType: 'image/jpeg', bytes: 200 },
      storage,
    );
    assert.ok(prep1.ok && prep2.ok);

    // 9. Retrying prepare with same uploadId returns same record without duplicate; changed album conflicts.
    const retryPrep1 = await preparePhotoUpload(
      guestUploader,
      { uploadId: up1Id, eventId: mehendiId, contentType: 'image/jpeg' },
      storage,
    );
    assert.ok(retryPrep1.ok);
    assert.equal(retryPrep1.data.id, prep1.data.id);
    assert.equal(retryPrep1.data.reused, true);
    const conflictPrep1 = await preparePhotoUpload(
      guestUploader,
      { uploadId: up1Id, eventId: receptionId, contentType: 'image/jpeg' },
      storage,
    );
    assert.equal(conflictPrep1.ok, false);
    assert.equal(conflictPrep1.status, 409);

    const stagingKey1 = await putStagedBytes(
      storage,
      prep1.data.putUrl,
      await sampleJpeg('GPS-ONE'),
      'image/jpeg',
    );
    await putStagedBytes(storage, prep2.data.putUrl, await sampleJpeg('GPS-TWO'), 'image/jpeg');

    const comp1 = await completePhotoUpload(guestUploader, prep1.data.id, storage);
    const comp2 = await completePhotoUpload(guestUploader, prep2.data.id, storage);
    assert.ok(comp1.ok && comp2.ok);
    assert.equal(comp1.data.status, 'PENDING');
    assert.equal(comp2.data.status, 'PENDING');

    // Replaying complete returns existing photo idempotently.
    const comp1Replay = await completePhotoUpload(guestUploader, prep1.data.id, storage);
    assert.ok(comp1Replay.ok);
    assert.equal(comp1Replay.data.id, comp1.data.id);

    // Metadata stripped from stored clean object, and staging object deleted.
    const savedDoc1 = await db
      .collection('photos')
      .findOne({ _id: new Types.ObjectId(comp1.data.id) });
    assert.equal(await storage.getObjectBytes(stagingKey1, 1024 * 1024), null);
    const cleanBytes1 = await storage.getObjectBytes(savedDoc1.imageKey, 1024 * 1024);
    assert.ok(cleanBytes1);
    assert.equal(cleanBytes1.includes(Buffer.from('GPS-ONE')), false);

    // Guests cannot view pending photos or list moderation queue.
    const guestPendingRead = await getPhotoSignedUrl(
      guestViewer,
      comp1.data.id,
      'DISPLAY',
      storage,
    );
    assert.equal(guestPendingRead.ok, false);
    assert.equal(guestPendingRead.status, 404);
    const guestQueue = await listModerationPhotos(guestViewer);
    assert.equal(guestQueue.ok, false);
    assert.equal(guestQueue.status, 403);

    // 10. Concurrent opposite reviews on photo 1: exactly one wins, second sees 409 ALREADY_REVIEWED.
    const [revA, revB] = await Promise.all([
      reviewPhoto({ scope: 'TEAM', account: adminA }, comp1.data.id, { decision: 'APPROVE' }),
      reviewPhoto({ scope: 'TEAM', account: adminA }, comp1.data.id, { decision: 'REJECT' }),
    ]);
    const won = [revA, revB].filter((r) => r.ok);
    const lost = [revA, revB].filter((r) => !r.ok);
    assert.equal(won.length, 1);
    assert.equal(lost.length, 1);
    assert.equal(lost[0].status, 409);
    assert.equal(lost[0].code, 'ALREADY_REVIEWED');

    // Reset photo 1 deterministically to PENDING for PRD acceptance assertion #3–#5:
    // Admin approves photo 1 and rejects photo 2.
    await db
      .collection('photos')
      .updateOne(
        { _id: new Types.ObjectId(comp1.data.id) },
        { $set: { status: 'PENDING' }, $unset: { reviewedAt: 1, reviewerId: 1 } },
      );
    const approved1 = await reviewPhoto({ scope: 'TEAM', account: adminA }, comp1.data.id, {
      decision: 'APPROVE',
    });
    const rejected2 = await reviewPhoto({ scope: 'TEAM', account: adminA }, comp2.data.id, {
      decision: 'REJECT',
    });
    assert.ok(approved1.ok && approved1.data.status === 'APPROVED');
    assert.ok(rejected2.ok && rejected2.data.status === 'REJECTED');

    // 4 & 5. Only approved photo appears in Mehendi; neither appears in Reception.
    const mehendiAlbum = await listAlbumPhotos(guestViewer, mehendiId);
    const receptionAlbum = await listAlbumPhotos(guestViewer, receptionId);
    assert.ok(mehendiAlbum.ok && receptionAlbum.ok);
    assert.deepEqual(
      mehendiAlbum.data.items.map((p) => p.id),
      [comp1.data.id],
    );
    assert.equal(receptionAlbum.data.items.length, 0);

    // Approved photo signed URL works for guests; rejected stays hidden.
    const okRead = await getPhotoSignedUrl(guestViewer, comp1.data.id, 'DOWNLOAD', storage);
    assert.ok(okRead.ok && okRead.data.url.includes('download='));
    const hiddenRejected = await getPhotoSignedUrl(guestViewer, comp2.data.id, 'DISPLAY', storage);
    assert.equal(hiddenRejected.ok, false);
    assert.equal(hiddenRejected.status, 404);

    // 6. Cross-wedding isolation: Wedding B cannot view, review or delete Wedding A's photo.
    const teamB = { scope: 'TEAM', account: adminB };
    assert.equal((await getPhotoSignedUrl(teamB, comp1.data.id, 'DISPLAY', storage)).status, 404);
    assert.equal((await reviewPhoto(teamB, comp1.data.id, { decision: 'REJECT' })).status, 404);
    assert.equal((await removePhoto(teamB, comp1.data.id, storage)).status, 404);

    // Team upload publishes directly to APPROVED after validation.
    const teamPrep = await preparePhotoUpload(
      { scope: 'TEAM', account: adminA },
      { uploadId: randomUUID(), eventId: receptionId, contentType: 'image/jpeg' },
      storage,
    );
    assert.ok(teamPrep.ok);
    await putStagedBytes(storage, teamPrep.data.putUrl, await sampleJpeg('TEAM-PIC'), 'image/jpeg');
    const teamComp = await completePhotoUpload(
      { scope: 'TEAM', account: adminA },
      teamPrep.data.id,
      storage,
    );
    assert.ok(teamComp.ok && teamComp.data.status === 'APPROVED');

    // 8. Invalid upload bytes (HTML disguised as JPEG) are rejected cleanly.
    const badPrep = await preparePhotoUpload(
      guestUploader,
      { uploadId: randomUUID(), eventId: mehendiId, contentType: 'image/jpeg' },
      storage,
    );
    assert.ok(badPrep.ok);
    await putStagedBytes(
      storage,
      badPrep.data.putUrl,
      Buffer.from('<html>evil</html>'),
      'image/jpeg',
    );
    const badComp = await completePhotoUpload(guestUploader, badPrep.data.id, storage);
    assert.equal(badComp.ok, false);
    assert.equal(badComp.status, 415);

    // 7. Revoked link denies access immediately.
    const revLink = await revokeGalleryLink(adminA, viewLinkRes.data.link.id);
    assert.ok(revLink.ok);
    assert.equal((await verifyGalleryLinkToken(viewToken)).status, 403);
    assert.equal((await listAlbums(guestViewer)).status, 403);

    // Expired gallery denies access immediately even BEFORE physical cleanup runs.
    await db
      .collection('weddings')
      .updateOne({ _id: weddingA }, { $set: { galleryEndAt: new Date(Date.now() - 60_000) } });
    assert.equal((await listAlbums(guestUploader)).status, 410);
    assert.equal(
      (await getPhotoSignedUrl(guestUploader, comp1.data.id, 'DISPLAY', storage)).status,
      410,
    );

    // Cleanup retains keys on simulated storage outage, then deletes cleanly once recovered.
    await db
      .collection('photos')
      .updateOne(
        { _id: new Types.ObjectId(comp2.data.id) },
        { $set: { purgeAt: new Date(Date.now() - 1000) } },
      );
    const rejectedDoc = await db
      .collection('photos')
      .findOne({ _id: new Types.ObjectId(comp2.data.id) });
    setMockDeleteFailure(rejectedDoc.imageKey, true);
    const failedCleanup = await cleanupExpiredPhotos(new Date(), 50, storage);
    assert.ok(failedCleanup.retained >= 1);
    const stillThere = await db
      .collection('photos')
      .findOne({ _id: new Types.ObjectId(comp2.data.id) });
    assert.equal(stillThere.imageKey, rejectedDoc.imageKey);

    setMockDeleteFailure(rejectedDoc.imageKey, false);
    const okCleanup = await cleanupExpiredPhotos(new Date(), 50, storage);
    assert.ok(okCleanup.deleted >= 1);
    assert.equal(
      await db.collection('photos').findOne({ _id: new Types.ObjectId(comp2.data.id) }),
      null,
    );

    // Wedding with unknown date leaves galleryEndAt null.
    await db
      .collection('weddings')
      .updateOne({ _id: weddingIds[1] }, { $unset: { galleryEndAt: 1, weddingDate: 1 } });
    const unknownAlbums = await listAlbums(teamB);
    assert.ok(unknownAlbums.ok);
    assert.equal(unknownAlbums.data.galleryEndAt, null);
    assert.equal(unknownAlbums.data.isExpired, false);
  } finally {
    clearMockStorage();
    const grantIds = (
      await db
        .collection('accessGrants')
        .find({ weddingId: { $in: weddingIds } })
        .project({ _id: 1 })
        .toArray()
    ).map((doc) => doc._id);
    if (grantIds.length) {
      await db.collection('sessions').deleteMany({ grantId: { $in: grantIds } });
    }
    await Promise.all([
      db.collection('photos').deleteMany({ weddingId: { $in: weddingIds } }),
      db.collection('accessGrants').deleteMany({ weddingId: { $in: weddingIds } }),
      db.collection('events').deleteMany({ weddingId: { $in: weddingIds } }),
      db.collection('tasks').deleteMany({ weddingId: { $in: weddingIds } }),
      db.collection('memberships').deleteMany({ weddingId: { $in: weddingIds } }),
      db.collection('weddings').deleteMany({ _id: { $in: weddingIds } }),
      db.collection('sessions').deleteMany({ userId: { $in: userIds } }),
      db.collection('users').deleteMany({ _id: { $in: userIds } }),
    ]);
    await db.close();
  }
});
