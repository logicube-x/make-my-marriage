import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';

const { acceptInviteSchema, inviteCreateSchema } = await import('./member.schema.ts');

test('invite create schema validates email and role and rejects unknown fields', () => {
  const valid = inviteCreateSchema({ email: '  Partner@Example.COM ', role: 'ORGANISER' });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.email, 'partner@example.com');
    assert.equal(valid.data.role, 'ORGANISER');
  }
  assert.equal(inviteCreateSchema({ email: 'bad', role: 'ADMIN' }).ok, false);
  assert.equal(inviteCreateSchema({ email: 'foo@bar.com.', role: 'ADMIN' }).ok, false);
  assert.equal(inviteCreateSchema({ email: 'foo@bar..com', role: 'ADMIN' }).ok, false);
  assert.equal(inviteCreateSchema({ email: '.foo@bar.com', role: 'ADMIN' }).ok, false);
  assert.equal(inviteCreateSchema({ email: 'foo.@bar.com', role: 'ADMIN' }).ok, false);
  assert.equal(inviteCreateSchema({ email: 'a@b.com', role: 'GUEST' }).ok, false);
  assert.equal(inviteCreateSchema({ email: 'a@b.com', role: 'ADMIN', weddingId: 'x' }).ok, false);
});

test('accept invite schema enforces 43-char token and rejects extra fields', () => {
  const token = 'A'.repeat(43);
  assert.equal(acceptInviteSchema({ token }).ok, true);
  assert.equal(acceptInviteSchema({ token: 'short' }).ok, false);
  assert.equal(acceptInviteSchema({ token, role: 'ORGANISER' }).ok, false);
});
