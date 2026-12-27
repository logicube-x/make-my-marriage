import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, writeFile, readFile, unlink, rmdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { OAuth2Client } from 'google-auth-library';
import { connect } from '../scripts/connect-gmail.mjs';

test('local Gmail consent checks state and browser, then saves only verified credentials', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'mmm-test-'));
  const file = join(dir, '.env.local');
  await writeFile(file, 'OTHER=keep\nGMAIL_REFRESH_TOKEN=old\nINVITATION_PROVIDER=resend\n');
  const callback = '/api/v1/mail/google/callback';
  Object.assign(process.env, {
    GMAIL_CLIENT_ID: 'test',
    GMAIL_CLIENT_SECRET: 'test',
    GMAIL_REDIRECT_URI: 'http://localhost:3000' + callback,
  });
  const exchange = t.mock.method(OAuth2Client.prototype, 'getToken', async () => ({
    tokens: {
      id_token: 'fake',
      refresh_token: 'new-token',
      scope: 'https://www.googleapis.com/auth/gmail.send',
    },
  }));
  t.mock.method(OAuth2Client.prototype, 'verifyIdToken', async () => ({
    getPayload: () => ({ email_verified: true, email: 'user@example.invalid' }),
  }));
  const server = await connect(file, 0);
  t.after(async () => {
    server.close();
    await unlink(file);
    await rmdir(dir);
  });
  await once(server, 'listening');
  function get(path, cookie = '') {
    return new Promise((resolve, reject) => {
      request(
        {
          hostname: '127.0.0.1',
          port: server.address().port,
          path,
          headers: { host: 'localhost:3000', cookie },
        },
        (res) => {
          res.resume();
          resolve(res);
        },
      )
        .on('error', reject)
        .end();
    });
  }
  const start = await get('/connect-gmail');
  const params = new URL(start.headers.location).searchParams;
  assert.equal(params.get('code_challenge_method'), 'S256');
  assert.equal(params.get('redirect_uri'), process.env.GMAIL_REDIRECT_URI);
  const cookie = start.headers['set-cookie'][0].split(';')[0];
  const url = callback + '?code=example&state=' + params.get('state');
  assert.equal((await get(url)).statusCode, 400);
  assert.equal((await get(url + 'bad', cookie)).statusCode, 400);
  assert.equal(exchange.mock.callCount(), 0);
  assert.equal((await get(url, cookie)).statusCode, 200);
  const content = await readFile(file, 'utf8');
  assert.match(content, /OTHER=keep/);
  assert.match(content, /GMAIL_REFRESH_TOKEN=new-token/);
  assert.match(content, /INVITATION_PROVIDER=gmail/);
  assert.doesNotMatch(content, /old|resend/);
  assert.equal((await stat(file)).mode & 0o777, 0o600);
});
