import assert from 'node:assert/strict';
import test from 'node:test';
import './register-hooks.mjs';

const { createS3Storage, resolveS3Config } =
  await import('../src/server/integrations/r2/storage.ts');

test('resolveS3Config parses Backblaze B2 env vars and infers region from endpoint', () => {
  const saved = { ...process.env };
  try {
    delete process.env.STORAGE_REGION;
    delete process.env.R2_ACCOUNT_ID;
    process.env.STORAGE_ENDPOINT = 'https://s3.us-west-004.backblazeb2.com/';
    process.env.STORAGE_BUCKET = 'mmm-private-test';
    process.env.STORAGE_ACCESS_KEY_ID = 'b2-key-id';
    process.env.STORAGE_SECRET_ACCESS_KEY = 'b2-app-key';

    const cfg = resolveS3Config();
    assert.ok(cfg);
    assert.equal(cfg.endpoint, 'https://s3.us-west-004.backblazeb2.com');
    assert.equal(cfg.region, 'us-west-004');
    assert.equal(cfg.bucket, 'mmm-private-test');
  } finally {
    process.env = saved;
  }
});

test('createS3Storage generates short-lived presigned PUT and GET URLs for Backblaze B2', async () => {
  const storage = createS3Storage({
    endpoint: 'https://s3.us-west-004.backblazeb2.com',
    region: 'us-west-004',
    bucket: 'mmm-private-test',
    accessKeyId: '004testkeyid',
    secretAccessKey: 'K004testsecretkey',
  });

  const put = await storage.createPresignedPut('staging/wedding1/upload1', 'image/jpeg', 1024, 300);
  assert.match(
    put.url,
    /^https:\/\/s3\.us-west-004\.backblazeb2\.com\/mmm-private-test\/staging\//,
  );
  assert.match(put.url, /X-Amz-Expires=300/);
  assert.match(put.url, /X-Amz-Signature=/);

  const get = await storage.createPresignedGet(
    'img/wedding1/event1/photo.jpg',
    'DOWNLOAD',
    'mehendi photo!.jpg',
    60,
  );
  assert.match(get.url, /^https:\/\/s3\.us-west-004\.backblazeb2\.com\/mmm-private-test\/img\//);
  assert.match(get.url, /X-Amz-Expires=60/);
  assert.match(get.url, /response-content-disposition=attachment/);
});
