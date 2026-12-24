import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import test from 'node:test';
import { connectMongoDB } from '../src/server/mongodb.ts';

const origin = 'http://localhost:3000';
const url = origin + '/api/v1/auth/';
const email = 'auth-test-' + randomUUID() + '@example.invalid';
const credentials = { email, password: randomUUID() };
const fields = { ...credentials, fullName: 'Test Planner' };
const headers = { origin, 'content-type': 'application/json' };
const mailFiles = [];
const autoLogin = process.env.AUTH_DEV_AUTO_LOGIN === '1';
const autoVerify = process.env.AUTH_DEV_AUTO_VERIFY === '1';
const post = (route, body, cookie = '', extra = {}) =>
  fetch(url + route, {
    method: 'POST',
    headers: { ...headers, cookie, ...extra },
    body: JSON.stringify(body),
  });
const read = (route, cookie) => fetch(url + route, { headers: { cookie } });

async function homeFooter(cookie) {
  const response = await fetch(origin, { headers: { cookie } });
  assert.equal(response.status, 200);
  const footer = (await response.text()).match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/);
  assert.ok(footer);
  return footer[1];
}

function cookieOf(response) {
  const value = response.headers.get('set-cookie');
  assert.ok(
    value &&
      /Secure/i.test(value) &&
      /HttpOnly/i.test(value) &&
      /SameSite=Lax/i.test(value) &&
      /Path=\//i.test(value) &&
      !/Domain=/i.test(value),
  );
  return value.split(';')[0];
}

test('MongoDB email registration, verification, login and revocation', async () => {
  assert.ok(
    /dev|local|test/i.test(process.env.MONGODB_DB_NAME ?? '') &&
      (autoLogin || autoVerify || process.env.AUTH_LOCAL_MAIL === '1') &&
      !process.env.RESEND_API_KEY,
    'Only run with development MongoDB and local authentication',
  );
  const db = await connectMongoDB();
  const users = db.collection('users'),
    sessions = db.collection('sessions');
  try {
    assert.equal(
      (await post('register', fields, '', { origin: 'https://other.invalid' })).status,
      403,
    );
    assert.equal((await post('register', { ...fields, role: 'ADMIN' })).status, 400);
    assert.equal((await post('register', { ...fields, password: 'short' })).status, 400);
    const signup = await post('register', fields);
    assert.equal(signup.status, autoLogin || autoVerify ? 200 : 202);
    const data = await signup.json();
    assert.equal(data.requestId, signup.headers.get('x-request-id'));
    const user = await users.findOne({ emailKey: email });
    assert.ok(user?.passwordHash.startsWith('$argon2id$') && !user.password);
    const signupCookie = cookieOf(signup);
    if (autoVerify) {
      assert.equal(data.data.authenticated, true);
      assert.equal(data.data.delivery, undefined);
      assert.ok(!user.verification && user.verifiedAt);
      assert.equal((await read('me', signupCookie)).status, 200);
      const verifiedSession = await sessions.findOne({ userId: user._id });
      assert.equal(verifiedSession.localOnly, false);
    } else if (autoLogin) {
      assert.equal(data.data.authenticated, true);
      assert.equal(data.data.delivery, undefined);
      assert.ok(!user.verification && !user.verifiedAt);
      assert.equal((await read('me', signupCookie)).status, 200);
      const localSession = await sessions.findOne({ userId: user._id });
      assert.equal(localSession.localOnly, true);
      // Simulate a signup that had not finished the old verification step.
      await users.updateOne(
        { _id: user._id },
        { $set: { verification: { digest: 'pending', expiresAt: new Date(Date.now() + 60000) } } },
      );
    } else {
      assert.equal(data.data.delivery, 'local');
      assert.match(data.requestId, /^[a-f0-9-]{36}$/);
      const file = '.auth-mail/' + data.requestId + '.txt';
      mailFiles.push(file);
      const token = (await readFile(file, 'utf8')).match(/\b\d{8}\b/)?.[0];
      assert.ok(token);
      const challenge = signupCookie;
      assert.equal((await post('login', credentials)).status, 403);
      assert.equal((await post('verify', { token })).status, 400);
      const results = await Promise.all([1, 2].map(() => post('verify', { token }, challenge)));
      assert.deepEqual(results.map((r) => r.status).sort(), [204, 400]);
    }
    assert.equal(
      (await post('register', { ...fields, password: randomUUID(), email: email.toUpperCase() }))
        .status,
      autoLogin || autoVerify ? 409 : 202,
    );
    assert.equal(await users.countDocuments({ emailKey: email }), 1);
    assert.equal((await post('login', { ...credentials, password: 'incorrect' })).status, 401);
    const first = await post('login', credentials, autoLogin || autoVerify ? signupCookie : '');
    if (autoLogin || autoVerify) assert.equal((await read('me', signupCookie)).status, 401);
    assert.equal(first.status, 200);
    const old = cookieOf(first);
    const current = cookieOf(await post('login', credentials, old));
    assert.ok(current !== old);
    const signedInFooter = await homeFooter(current);
    assert.match(signedInFooter, /href="\/account"[^>]*>My account</);
    assert.doesNotMatch(signedInFooter, /href="\/(login|signup)"/);
    assert.equal((await read('me', old)).status, 401);
    const me = await read('me', current);
    assert.equal(me.status, 200);
    assert.match(me.headers.get('cache-control'), /no-store/);
    const identity = (await me.json()).data;
    assert.equal(identity.user.email, email);
    assert.equal(identity.membership, null);
    assert.ok(!('passwordHash' in identity.user));
    const account = await fetch(origin + '/account', { headers: { cookie: current } });
    assert.match(await account.text(), /href="\/onboarding"/);
    const onboarding = await fetch(origin + '/onboarding', {
      headers: { cookie: current },
      redirect: 'manual',
    });
    assert.equal(onboarding.status, 200);
    assert.match(onboarding.headers.get('cache-control'), /no-store/);
    const markup = await onboarding.text();
    for (const role of ['BRIDE', 'GROOM', 'RELATIVE']) {
      assert.match(markup, new RegExp(`<input[^>]*type="radio"[^>]*value="${role}"`));
    }
    const session = await sessions.findOne({ userId: user._id });
    assert.ok(
      session.tokenDigest === createHash('sha256').update(current.split('=')[1]).digest('hex') &&
        !session.token,
    );
    assert.equal((await post('logout', {}, current)).status, 403);
    const csrf = await read('csrf?scope=TEAM', current);
    assert.equal(csrf.status, 200);
    const logout = await post('logout', {}, current, {
      'X-CSRF-Token': (await csrf.json()).data.token,
    });
    assert.equal(logout.status, 204);
    assert.ok(logout.headers.get('set-cookie')?.includes('Max-Age=0'));
    assert.equal(await sessions.countDocuments({ userId: user._id }), 0);
    assert.equal((await read('me', current)).status, 401);
    const signedOutOnboarding = await fetch(origin + '/onboarding', {
      headers: { cookie: current },
      redirect: 'manual',
    });
    assert.equal(signedOutOnboarding.status, 307);
    assert.equal(signedOutOnboarding.headers.get('location'), '/login');
    const signedOutFooter = await homeFooter(current);
    assert.match(signedOutFooter, /href="\/login"[^>]*>Sign in</);
    assert.match(signedOutFooter, /href="\/signup"[^>]*>Start planning</);
    assert.doesNotMatch(signedOutFooter, /href="\/account"/);
    const expired = cookieOf(await post('login', credentials));
    await sessions.updateOne({ userId: user._id }, { $set: { expiresAt: new Date(0) } });
    assert.equal((await read('me', expired)).status, 401);
    const stale = cookieOf(await post('login', credentials));
    await users.updateOne({ _id: user._id }, { $inc: { sessionVersion: 1 } });
    assert.equal((await read('me', stale)).status, 401);
    for (let i = 0; i < 3; i++) await post('register', fields);
    const limited = await post('register', fields);
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get('Retry-After')) > 0);
  } finally {
    const row = await users.findOne({ emailKey: email });
    if (row) {
      await sessions.deleteMany({ userId: row._id });
      await users.deleteOne({ _id: row._id, emailKey: email });
    }
    for (const file of mailFiles) await rm(file, { force: true });
    await db.close();
  }
});
