import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';

const {
  guestExchangeSchema,
  guestRsvpSchema,
  householdCreateSchema,
  householdFilterSchema,
  householdPatchSchema,
} = await import('./household.schema.ts');

test('household email validation rejects malformed domains on create and edit', () => {
  const family = {
    contactName: 'Test family',
    cardStyle: 'GENERAL',
    eventIds: ['6851a4e50b67b1cd7e203a41'],
  };
  for (const email of [
    'test@-bad.example.invalid',
    'test@bad-.example.invalid',
    'test@bad_label.example.invalid',
    'test@example..invalid',
    'test@' + 'a'.repeat(64) + '.invalid',
    'test..name@example.invalid',
    'test@@example.invalid',
  ]) {
    assert.equal(householdCreateSchema({ ...family, email }).ok, false, email);
    assert.equal(householdPatchSchema({ rev: 0, email }).ok, false, email);
  }
  const email = 'test.name+qa@my-family.example.invalid';
  assert.equal(householdCreateSchema({ ...family, email }).ok, true);
  assert.equal(householdPatchSchema({ rev: 0, email }).ok, true);
});

test('household create and patch schemas reject duplicates and unsafe fields', () => {
  const e1 = '6851a4e50b67b1cd7e203a41';
  const e2 = '6851a4e50b67b1cd7e203a42';

  const valid = householdCreateSchema({
    contactName: '  Mansuri family  ',
    email: 'MANSURI@Example.COM',
    cardStyle: 'GENERAL',
    eventIds: [e1, e2],
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.contactName, 'Mansuri family');
    assert.equal(valid.data.email, 'mansuri@example.com');
  }

  // Draft without email is allowed.
  assert.equal(
    householdCreateSchema({ contactName: 'Patel family', cardStyle: 'NAMED', eventIds: [e1] }).ok,
    true,
  );
  // Duplicate eventIds rejected.
  assert.equal(
    householdCreateSchema({ contactName: 'Shah', cardStyle: 'GENERAL', eventIds: [e1, e1] }).ok,
    false,
  );
  // Empty eventIds rejected.
  assert.equal(
    householdCreateSchema({ contactName: 'Shah', cardStyle: 'GENERAL', eventIds: [] }).ok,
    false,
  );
  // Unknown fields rejected.
  assert.equal(
    householdCreateSchema({
      contactName: 'Shah',
      cardStyle: 'GENERAL',
      eventIds: [e1],
      headcount: 5,
    }).ok,
    false,
  );
  // Trailing/double-dot emails rejected.
  assert.equal(
    householdCreateSchema({
      contactName: 'Shah',
      email: 'foo@bar.com.',
      cardStyle: 'GENERAL',
      eventIds: [e1],
    }).ok,
    false,
  );
  assert.equal(
    householdCreateSchema({
      contactName: 'Shah',
      email: 'foo@bar..com',
      cardStyle: 'GENERAL',
      eventIds: [e1],
    }).ok,
    false,
  );
  // Patch requires rev and at least one change.
  assert.equal(householdPatchSchema({ contactName: 'Shah' }).ok, false);
  assert.equal(householdPatchSchema({ rev: 0 }).ok, false);
  assert.equal(householdPatchSchema({ rev: 0, email: null }).ok, true);
  assert.equal(householdFilterSchema(new URLSearchParams(`eventId=${e1}&answer=YES`)).ok, true);
  assert.equal(householdFilterSchema(new URLSearchParams('bad=1')).ok, false);
});

test('guest exchange and RSVP schemas enforce strict payloads', () => {
  assert.equal(guestExchangeSchema({ token: 'A'.repeat(43) }).ok, true);
  assert.equal(guestExchangeSchema({ token: 'bad' }).ok, false);
  assert.equal(guestRsvpSchema({ answer: 'YES', rev: 0 }).ok, true);
  assert.equal(guestRsvpSchema({ answer: 'NO', rev: 1 }).ok, true);
  assert.equal(guestRsvpSchema({ answer: 'PENDING', rev: 0 }).ok, false);
  assert.equal(guestRsvpSchema({ answer: 'YES', rev: 0, householdId: 'x' }).ok, false);
});
