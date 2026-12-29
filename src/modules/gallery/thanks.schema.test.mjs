import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';

const { buildThanksEmail } = await import('./thanks-email.ts');
const { parseThankYouMessage, parseThanksPreview, parseThanksSend } =
  await import('./thanks.schema.ts');

test('parseThankYouMessage validates length and rejects extra fields', () => {
  assert.equal(parseThankYouMessage({ message: 'Too short' }).success, false);
  assert.equal(
    parseThankYouMessage({
      message: 'Thank you so much for celebrating with us!',
      extra: true,
    }).success,
    false,
  );
  assert.equal(
    parseThankYouMessage({
      message: 'Thank you so much for celebrating with us!',
    }).success,
    true,
  );
});

test('parseThanksPreview validates ObjectId array and rejects unknown keys', () => {
  const validId = '507f1f77bcf86cd799439011';
  assert.equal(parseThanksPreview({ householdIds: [] }).success, false);
  assert.equal(parseThanksPreview({ householdIds: ['bad-id'] }).success, false);
  assert.equal(parseThanksPreview({ householdIds: [validId], sneaky: 1 }).success, false);
  assert.equal(parseThanksPreview({ householdIds: [validId], allowUpload: 'yes' }).success, false);
  assert.equal(parseThanksPreview({ householdIds: [validId], allowUpload: true }).success, true);
  assert.equal(parseThanksPreview({ householdIds: [validId] }).success, true);
});

test('parseThanksSend defaults allowUpload to false and validates boolean', () => {
  const validId = '507f1f77bcf86cd799439011';
  const base = {
    campaignId: validId,
    selectionDigest: 'a'.repeat(32),
    householdIds: [validId],
    subject: 'Thank you',
    message: 'Thank you so much for celebrating with us!',
    expiresAt: '2027-06-30T23:59:59.000Z',
  };
  const omitted = parseThanksSend(base);
  assert.equal(omitted.success, true);
  if (omitted.success) assert.equal(omitted.data.allowUpload, false);

  const enabled = parseThanksSend({ ...base, allowUpload: true });
  assert.equal(enabled.success, true);
  if (enabled.success) assert.equal(enabled.data.allowUpload, true);

  assert.equal(parseThanksSend({ ...base, allowUpload: 'yes' }).success, false);
});

test('buildThanksEmail escapes HTML, includes gallery expiry date, and omits expiry when null', () => {
  const withExpiry = buildThanksEmail({
    to: 'family@example.invalid',
    householdName: 'Sharma <script>',
    weddingName: 'Riya & Kabir’s Wedding',
    subject: 'Thank you\r\ninjected',
    message: 'Thanks for coming! <img src=x onerror=alert(1)>',
    galleryUrl: 'https://makemymarriag.me/gallery#token=' + 'a'.repeat(43),
    galleryEndAt: '2027-06-30T23:59:59.000Z',
    albumNames: ['Mehendi', 'Reception'],
    approvedPhotoCount: 12,
  });

  assert.deepEqual(withExpiry.to, ['family@example.invalid']);
  assert.equal(withExpiry.subject, 'Thank you injected');
  assert.match(withExpiry.html, /&lt;script&gt;/);
  assert.match(withExpiry.html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(withExpiry.text, /2027/);
  assert.match(withExpiry.html, /2027/);
  assert.match(withExpiry.text, /Mehendi, Reception/);

  const noExpiry = buildThanksEmail({
    to: 'family@example.invalid',
    householdName: 'Patel Family',
    weddingName: 'Riya & Kabir’s Wedding',
    subject: 'Thank you',
    message: 'Thanks for coming!',
    galleryUrl: 'https://makemymarriag.me/gallery#token=' + 'b'.repeat(43),
    galleryEndAt: null,
    albumNames: [],
    approvedPhotoCount: 0,
  });
  assert.doesNotMatch(noExpiry.text, /before /i);
});
