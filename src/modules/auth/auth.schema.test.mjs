import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forgotPasswordSchema, resetPasswordSchema } from './auth.schema.ts';

const validToken = 'A'.repeat(43);

test('forgotPasswordSchema trims and lowercases valid email', () => {
  assert.deepEqual(forgotPasswordSchema({ email: '  Riya@Example.com ' }), {
    email: 'riya@example.com',
  });
});

test('forgotPasswordSchema rejects invalid email and unknown fields', () => {
  assert.equal(forgotPasswordSchema({}), null);
  assert.equal(forgotPasswordSchema({ email: 'not-an-email' }), null);
  assert.equal(forgotPasswordSchema({ email: 'a@b.com', extra: true }), null);
  assert.equal(forgotPasswordSchema({ email: 'a'.repeat(250) + '@b.com' }), null);
});

test('resetPasswordSchema accepts valid 43-char token and 8+ char password', () => {
  assert.deepEqual(resetPasswordSchema({ token: validToken, password: 'strong-password' }), {
    token: validToken,
    password: 'strong-password',
  });
});

test('resetPasswordSchema rejects bad tokens, short/long passwords and extra keys', () => {
  assert.equal(resetPasswordSchema({ token: 'short', password: 'strong-password' }), null);
  assert.equal(resetPasswordSchema({ token: validToken, password: 'short' }), null);
  assert.equal(resetPasswordSchema({ token: validToken, password: 'a'.repeat(257) }), null);
  assert.equal(
    resetPasswordSchema({ token: validToken, password: 'strong-password', extra: 1 }),
    null,
  );
  assert.equal(resetPasswordSchema({ token: validToken }), null);
});
