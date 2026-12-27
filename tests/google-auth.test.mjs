import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import './register-hooks.mjs';

const {
  createGoogleAuthUrl,
  googleCallbackUrl,
  parseGoogleOAuthCookie,
  safeEqualStrings,
  serializeGoogleOAuthCookie,
  validateGoogleIdTokenPayload,
} = await import('../src/server/integrations/google/auth.ts');

test('Google OAuth start URL uses PKCE S256, openid email profile, state and nonce', () => {
  process.env.GOOGLE_AUTH_CLIENT_ID = 'client-123.apps.googleusercontent.com';
  process.env.GOOGLE_AUTH_CLIENT_SECRET = 'secret-test';
  const result = createGoogleAuthUrl('https://example.vercel.app/api/v1/auth/google/callback');
  assert.ok(result);
  const url = new URL(result.authUrl);
  assert.equal(url.origin, 'https://accounts.google.com');
  assert.equal(url.searchParams.get('client_id'), process.env.GOOGLE_AUTH_CLIENT_ID);
  assert.equal(url.searchParams.get('state'), result.cookiePayload.state);
  assert.equal(url.searchParams.get('nonce'), result.cookiePayload.nonce);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('scope'), 'openid email profile');
  const expectedChallenge = createHash('sha256')
    .update(result.cookiePayload.codeVerifier)
    .digest('base64url');
  assert.equal(url.searchParams.get('code_challenge'), expectedChallenge);
});

test('Google OAuth cookie parser rejects malformed and expired payloads', () => {
  const valid = {
    state: 's',
    nonce: 'n',
    codeVerifier: 'v',
    exp: Date.now() + 60_000,
  };
  assert.deepEqual(parseGoogleOAuthCookie(serializeGoogleOAuthCookie(valid)), valid);
  assert.equal(
    parseGoogleOAuthCookie(serializeGoogleOAuthCookie({ ...valid, exp: Date.now() - 1 })),
    null,
  );
  assert.equal(parseGoogleOAuthCookie('not-json'), null);
  assert.equal(parseGoogleOAuthCookie(undefined), null);
  assert.equal(safeEqualStrings('abc', 'abc'), true);
  assert.equal(safeEqualStrings('abc', 'abd'), false);
  assert.equal(safeEqualStrings('abc', 'abcd'), false);
});

test('Google ID token validation enforces issuer, audience, nonce and verified email', () => {
  const clientId = 'client-123.apps.googleusercontent.com';
  const nonce = 'nonce-xyz';
  const valid = {
    iss: 'https://accounts.google.com',
    aud: clientId,
    nonce,
    sub: 'google-sub-1',
    email: 'Guest@Gmail.com',
    email_verified: true,
    name: 'Guest User',
  };
  assert.deepEqual(validateGoogleIdTokenPayload(valid, clientId, nonce), {
    sub: 'google-sub-1',
    email: 'guest@gmail.com',
    fullName: 'Guest User',
  });
  assert.equal(
    validateGoogleIdTokenPayload({ ...valid, iss: 'https://evil.example' }, clientId, nonce),
    null,
  );
  assert.equal(
    validateGoogleIdTokenPayload({ ...valid, aud: 'other-client' }, clientId, nonce),
    null,
  );
  assert.equal(validateGoogleIdTokenPayload({ ...valid, nonce: 'wrong' }, clientId, nonce), null);
  assert.equal(
    validateGoogleIdTokenPayload({ ...valid, email_verified: false }, clientId, nonce),
    null,
  );
  assert.equal(validateGoogleIdTokenPayload({ ...valid, sub: '' }, clientId, nonce), null);
  assert.equal(validateGoogleIdTokenPayload({ ...valid, email: 'invalid' }, clientId, nonce), null);
});

test('googleCallbackUrl prefers APP_ORIGIN and strips trailing slashes', () => {
  const prevOrigin = process.env.APP_ORIGIN;
  const prevEnv = process.env.NODE_ENV;
  try {
    process.env.APP_ORIGIN = 'https://make-my-marriage-pi.vercel.app/';
    assert.equal(
      googleCallbackUrl('http://localhost:3000'),
      'https://make-my-marriage-pi.vercel.app/api/v1/auth/google/callback',
    );
    delete process.env.APP_ORIGIN;
    process.env.NODE_ENV = 'development';
    assert.equal(
      googleCallbackUrl('http://localhost:3000'),
      'http://localhost:3000/api/v1/auth/google/callback',
    );
    process.env.NODE_ENV = 'production';
    assert.equal(googleCallbackUrl('http://localhost:3000'), null);
  } finally {
    if (prevOrigin === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = prevOrigin;
    process.env.NODE_ENV = prevEnv;
  }
});
