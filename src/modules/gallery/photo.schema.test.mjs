import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';

const {
  decodePhotoCursor,
  encodePhotoCursor,
  galleryLinkCreateSchema,
  prepareUploadSchema,
  reviewPhotoSchema,
} = await import('./photo.schema.ts');

const validEventId = '670000000000000000000001';
const validUploadId = '9a3f535d-3774-4ceb-a7fa-11a5988ec331';

test('prepareUploadSchema enforces UUID, ObjectId, image type, 10 MB cap and rejects extra keys', () => {
  const ok = prepareUploadSchema({
    uploadId: validUploadId,
    eventId: validEventId,
    contentType: 'image/jpeg',
    bytes: 2048,
  });
  assert.equal(ok.ok, true);

  assert.equal(
    prepareUploadSchema({
      uploadId: validUploadId,
      eventId: validEventId,
      contentType: 'image/svg+xml',
    }).ok,
    false,
  );
  assert.equal(
    prepareUploadSchema({
      uploadId: validUploadId,
      eventId: validEventId,
      contentType: 'image/jpeg',
      bytes: 10 * 1024 * 1024 + 1,
    }).ok,
    false,
  );
  assert.equal(
    prepareUploadSchema({
      uploadId: validUploadId,
      eventId: validEventId,
      contentType: 'image/jpeg',
      extra: true,
    }).ok,
    false,
  );
});

test('reviewPhotoSchema accepts only APPROVE or REJECT with no extra fields', () => {
  assert.equal(reviewPhotoSchema({ decision: 'APPROVE' }).ok, true);
  assert.equal(reviewPhotoSchema({ decision: 'REJECT' }).ok, true);
  assert.equal(reviewPhotoSchema({ decision: 'DELETE' }).ok, false);
  assert.equal(reviewPhotoSchema({ decision: 'APPROVE', reviewerId: validEventId }).ok, false);
});

test('galleryLinkCreateSchema requires a future date and defaults allowUpload to false', () => {
  const future = new Date(Date.now() + 86_400_000).toISOString();
  const res = galleryLinkCreateSchema({ expiresAt: future });
  assert.equal(res.ok, true);
  assert.equal(res.data.allowUpload, false);

  assert.equal(
    galleryLinkCreateSchema({ expiresAt: new Date(Date.now() - 1000).toISOString() }).ok,
    false,
  );
  assert.equal(galleryLinkCreateSchema({ expiresAt: future, householdId: validEventId }).ok, false);
});

test('cursor round-trips safely and rejects malformed input', () => {
  const now = new Date('2027-02-14T10:00:00.000Z');
  const encoded = encodePhotoCursor(now, validEventId);
  const decoded = decodePhotoCursor(encoded);
  assert.ok(decoded);
  assert.equal(decoded.id, validEventId);
  assert.equal(decoded.createdAt.toISOString(), now.toISOString());
  assert.equal(decodePhotoCursor('bad-cursor'), null);
});
