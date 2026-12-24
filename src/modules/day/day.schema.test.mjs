import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';

const { dayEventPatchSchema, dayQuerySchema } = await import('./day.schema.ts');

test('day query schema accepts optional valid calendar date and rejects unknown params', () => {
  assert.deepEqual(dayQuerySchema(new URLSearchParams()), { ok: true });
  assert.deepEqual(dayQuerySchema(new URLSearchParams('date=')), { ok: true });
  assert.deepEqual(dayQuerySchema(new URLSearchParams('date=2027-02-14')), {
    ok: true,
    date: '2027-02-14',
  });
  assert.equal(dayQuerySchema(new URLSearchParams('date=2027-02-30')).ok, false);
  assert.equal(dayQuerySchema(new URLSearchParams('date=14-02-2027')).ok, false);
  assert.equal(dayQuerySchema(new URLSearchParams('role=ADMIN')).ok, false);
});

test('day event patch schema enforces rev, valid status/date/time, and rejects extra fields', () => {
  assert.deepEqual(dayEventPatchSchema({ rev: 0, status: 'IN_PROGRESS' }), {
    ok: true,
    data: { rev: 0, status: 'IN_PROGRESS' },
  });
  assert.deepEqual(dayEventPatchSchema({ rev: 3, localTime: '20:00' }), {
    ok: true,
    data: { rev: 3, localTime: '20:00' },
  });
  assert.deepEqual(dayEventPatchSchema({ rev: 1, localDate: '2027-02-15', localTime: '00:30' }), {
    ok: true,
    data: { rev: 1, localDate: '2027-02-15', localTime: '00:30' },
  });

  // Missing rev, no changes, bad values, unknown fields.
  assert.equal(dayEventPatchSchema({ status: 'COMPLETED' }).ok, false);
  assert.equal(dayEventPatchSchema({ rev: 0 }).ok, false);
  assert.equal(dayEventPatchSchema({ rev: -1, status: 'COMPLETED' }).ok, false);
  assert.equal(dayEventPatchSchema({ rev: 0, status: 'CANCELLED' }).ok, false);
  assert.equal(dayEventPatchSchema({ rev: 0, localTime: '25:00' }).ok, false);
  assert.equal(dayEventPatchSchema({ rev: 0, localDate: '2027-02-30' }).ok, false);
  assert.equal(dayEventPatchSchema({ rev: 0, status: 'COMPLETED', name: 'Hack' }).ok, false);
  assert.equal(dayEventPatchSchema({ rev: 0, status: 'COMPLETED', weddingId: 'x' }).ok, false);
});
