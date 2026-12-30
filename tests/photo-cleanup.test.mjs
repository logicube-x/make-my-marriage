import assert from 'node:assert/strict';
import test from 'node:test';
import './register-hooks.mjs';

const { verifyCronAuthorization } = await import('../src/server/security/cron-auth.ts');

test('verifyCronAuthorization fails closed when secret is unset or too short', () => {
  assert.deepEqual(verifyCronAuthorization('Bearer anything', undefined).status, 503);
  assert.deepEqual(verifyCronAuthorization('Bearer short', 'short').status, 503);
});

test('verifyCronAuthorization rejects missing, malformed, and wrong Bearer tokens', () => {
  const secret = 'cron-secret-value-at-least-16-chars';
  assert.equal(verifyCronAuthorization(null, secret).status, 401);
  assert.equal(verifyCronAuthorization('Basic ' + secret, secret).status, 401);
  assert.equal(verifyCronAuthorization('Bearer wrong-secret', secret).status, 401);
  assert.equal(verifyCronAuthorization('Bearer ', secret).status, 401);
});

test('verifyCronAuthorization accepts exact matching Bearer token', () => {
  const secret = 'cron-secret-value-at-least-16-chars';
  assert.deepEqual(verifyCronAuthorization(`Bearer ${secret}`, secret), { ok: true });
});
