import assert from 'node:assert/strict';
import test from 'node:test';
import './register-hooks.mjs';

const { buildCsv, csvCell } = await import('../src/lib/csv.ts');
const { safeFileSlug, whatsAppShareUrl } = await import('../src/lib/share.ts');
const { sitePutSchema } = await import('../src/modules/site/site.schema.ts');

test('whatsAppShareUrl safely encodes message and private link', () => {
  const url = 'https://makemymarriag.me/gallery#token=' + 'a'.repeat(43);
  const href = whatsAppShareUrl('Hi & welcome!', url);
  assert.ok(href.startsWith('https://wa.me/?text='));
  assert.ok(href.includes(encodeURIComponent('Hi & welcome!')));
  assert.ok(href.includes(encodeURIComponent(url)));
});

test('safeFileSlug produces clean kebab-case filenames', () => {
  assert.equal(safeFileSlug('Riya & Kabir’s Wedding!'), 'riya-kabir-s-wedding');
  assert.equal(safeFileSlug('   ', 'fallback'), 'fallback');
});

test('csvCell neutralizes formula injection and escapes quotes/newlines', () => {
  assert.equal(csvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(csvCell('+919876543210'), "'+919876543210");
  assert.equal(csvCell('-100'), "'-100");
  assert.equal(csvCell('@cmd'), "'@cmd");
  assert.equal(csvCell('Sharma, "Raj"'), '"Sharma, ""Raj"""');

  const csv = buildCsv(['Name', 'Amount'], [['Patel Family', '12500.00']]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /Name,Amount\r\nPatel Family,12500\.00\r\n/);
});

test('sitePutSchema validates gallery heroKey and rejects traversal strings', () => {
  const validKey =
    'img/507f1f77bcf86cd799439011/507f1f77bcf86cd799439012/123e4567-e89b-12d3-a456-426614174000.jpg';
  const ok = sitePutSchema({
    rev: 0,
    slug: 'riya-and-kabir',
    draft: {
      templateKey: 'classic',
      theme: 'forest',
      heroKey: validKey,
    },
  });
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.data.draft.heroKey, validKey);

  const bad = sitePutSchema({
    rev: 0,
    slug: 'riya-and-kabir',
    draft: {
      templateKey: 'classic',
      theme: 'forest',
      heroKey: 'https://evil.example/photo.jpg',
    },
  });
  assert.equal(bad.ok, false);
});
