import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';

const {
  normalizeSlug,
  parseYouTubeId,
  sitePublishSchema,
  sitePutSchema,
  streamLinkCreateSchema,
  streamPutSchema,
} = await import('./site.schema.ts');

test('slug normalization and site schemas validate templates, themes, and reject unknown fields', () => {
  assert.equal(normalizeSlug('  Riya-And-Kabir  '), 'riya-and-kabir');
  assert.equal(normalizeSlug('ab'), null);
  assert.equal(normalizeSlug('bad--slug'), null);
  assert.equal(normalizeSlug('-leading'), null);
  assert.equal(normalizeSlug('spaces here'), null);

  const valid = sitePutSchema({
    rev: 0,
    slug: 'riya-and-kabir',
    draft: {
      templateKey: 'classic',
      theme: 'marigold',
      couple: { brideName: 'Riya', groomName: 'Kabir' },
      intro: '  Join us in Ahmedabad.  ',
      thankYou: 'Thank you for celebrating with us.',
    },
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.draft.intro, 'Join us in Ahmedabad.');
    assert.equal(valid.data.draft.theme, 'marigold');
  }

  assert.equal(
    sitePutSchema({
      rev: 0,
      slug: 'riya-and-kabir',
      draft: { templateKey: 'neon', theme: 'forest' },
    }).ok,
    false,
  );
  assert.equal(
    sitePutSchema({
      rev: 0,
      slug: 'riya-and-kabir',
      draft: { templateKey: 'classic', theme: 'forest', published: true },
    }).ok,
    false,
  );
  assert.equal(
    sitePutSchema({
      rev: 0,
      slug: 'riya-and-kabir',
      draft: { templateKey: 'classic', theme: 'forest' },
      weddingId: 'x',
    }).ok,
    false,
  );

  assert.deepEqual(sitePublishSchema({ rev: 2 }), { ok: true, rev: 2 });
  assert.equal(sitePublishSchema({ rev: -1 }).ok, false);
  assert.equal(sitePublishSchema({ rev: 0, extra: true }).ok, false);
});

test('YouTube URL parser and stream schemas validate HTTPS hosts and video IDs', () => {
  const id = 'dQw4w9WgXcQ';
  assert.equal(parseYouTubeId(id), id);
  assert.equal(parseYouTubeId(`https://www.youtube.com/watch?v=${id}`), id);
  assert.equal(parseYouTubeId(`https://youtube.com/live/${id}`), id);
  assert.equal(parseYouTubeId(`https://youtu.be/${id}`), id);
  assert.equal(parseYouTubeId(`https://www.youtube.com/embed/${id}`), id);
  assert.equal(parseYouTubeId(`https://m.youtube.com/watch?v=${id}`), id);

  assert.equal(parseYouTubeId(`http://www.youtube.com/watch?v=${id}`), null);
  assert.equal(parseYouTubeId(`https://evil.example/watch?v=${id}`), null);
  assert.equal(parseYouTubeId('https://www.youtube.com/watch?v=short'), null);
  assert.equal(parseYouTubeId('https://www.youtube.com/playlist?list=PL12345'), null);
  assert.equal(parseYouTubeId(`https://youtu.be/${id}/extra`), null);

  assert.deepEqual(streamPutSchema({ url: `https://youtube.com/live/${id}`, enabled: true }), {
    ok: true,
    data: { youtubeId: id, enabled: true },
  });
  assert.deepEqual(streamPutSchema({ url: '', enabled: false }), {
    ok: true,
    data: { youtubeId: null, enabled: false },
  });
  assert.equal(streamPutSchema({ url: '', enabled: true }).ok, false);
  assert.equal(
    streamPutSchema({ url: 'https://evil.example/live/12345678901', enabled: true }).ok,
    false,
  );
  assert.equal(streamPutSchema({ url: '', enabled: false, weddingId: 'x' }).ok, false);

  assert.equal(streamLinkCreateSchema({ kind: 'STREAM', expiresInDays: 7 }).ok, true);
  assert.equal(streamLinkCreateSchema({ kind: 'FAMILY', expiresInDays: 7 }).ok, false);
  assert.equal(streamLinkCreateSchema({ kind: 'STREAM', expiresInDays: 0 }).ok, false);
  assert.equal(
    streamLinkCreateSchema({ kind: 'STREAM', expiresAt: '2020-01-01T00:00:00Z' }).ok,
    false,
  );
});
