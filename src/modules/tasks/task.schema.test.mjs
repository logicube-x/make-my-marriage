import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';

const { isTaskOverdue, taskCreateSchema, taskFilterSchema, taskPatchSchema } =
  await import('./task.schema.ts');

test('task create schema validates fields and rejects unsafe inputs', () => {
  const valid = taskCreateSchema({
    title: '  Confirm caterer  ',
    eventId: '6851a4e50b67b1cd7e203a41',
    dueOn: '2027-02-07',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.title, 'Confirm caterer');
    assert.equal(valid.data.dueOn, '2027-02-07');
  }

  assert.equal(taskCreateSchema({ title: '   ' }).ok, false);
  assert.equal(taskCreateSchema({ title: 'Book DJ', weddingId: 'abc' }).ok, false);
  assert.equal(taskCreateSchema({ title: 'Book DJ', status: 'COMPLETED' }).ok, false);
  assert.equal(taskCreateSchema({ title: 'Book DJ', eventId: 'not-an-id' }).ok, false);
  assert.equal(taskCreateSchema({ title: 'Book DJ', dueOn: '2027-02-29' }).ok, false);
});

test('task patch and filter schemas validate allowed values', () => {
  assert.equal(taskPatchSchema({}).ok, false);
  assert.equal(taskPatchSchema({ status: 'DONE' }).ok, false);
  assert.equal(taskPatchSchema({ status: 'COMPLETED' }).ok, true);
  assert.equal(taskPatchSchema({ dueOn: null, eventId: null, assigneeId: null }).ok, true);
  assert.equal(taskFilterSchema(new URLSearchParams('status=PENDING')).ok, true);
  assert.equal(taskFilterSchema(new URLSearchParams('unknown=1')).ok, false);
  assert.equal(taskFilterSchema(new URLSearchParams('eventId=bad')).ok, false);
});

test('isTaskOverdue flags only pending tasks due before today', () => {
  assert.equal(isTaskOverdue('PENDING', '2026-12-23', '2026-12-24'), true);
  assert.equal(isTaskOverdue('PENDING', '2026-12-24', '2026-12-24'), false);
  assert.equal(isTaskOverdue('PENDING', '2026-12-25', '2026-12-24'), false);
  assert.equal(isTaskOverdue('PENDING', undefined, '2026-12-24'), false);
  assert.equal(isTaskOverdue('COMPLETED', '2026-12-20', '2026-12-24'), false);
});
