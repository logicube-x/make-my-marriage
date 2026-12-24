import assert from 'node:assert/strict';
import test from 'node:test';
import '../../../tests/register-hooks.mjs';

const { formatPaiseForInput, formatPaiseInr, parseInrToPaise } =
  await import('./expense-currency.ts');
const {
  decodeExpenseCursor,
  encodeExpenseCursor,
  expenseCreateSchema,
  expenseDeleteSchema,
  expenseListQuerySchema,
  expensePatchSchema,
} = await import('./expense.schema.ts');

test('INR currency helpers convert accurately without float drift', () => {
  assert.equal(parseInrToPaise('8500'), 850000);
  assert.equal(parseInrToPaise('8500.5'), 850050);
  assert.equal(parseInrToPaise('8500.50'), 850050);
  assert.equal(parseInrToPaise('30,000'), 3000000);
  assert.equal(parseInrToPaise('1,25,000.05'), 12500005);
  assert.equal(parseInrToPaise('0.01'), 1);

  assert.equal(parseInrToPaise(''), null);
  assert.equal(parseInrToPaise('0'), null);
  assert.equal(parseInrToPaise('0.00'), null);
  assert.equal(parseInrToPaise('-5'), null);
  assert.equal(parseInrToPaise('10.123'), null);
  assert.equal(parseInrToPaise('abc'), null);

  assert.equal(formatPaiseForInput(850000), '8500');
  assert.equal(formatPaiseForInput(850050), '8500.50');
  assert.equal(formatPaiseForInput(850005), '8500.05');

  assert.equal(formatPaiseInr(5500000), '₹55,000');
  assert.equal(formatPaiseInr(850050), '₹8,500.50');
});

test('expense create, patch, and delete schemas enforce strict fields and positive integer paise', () => {
  const validPayload = {
    requestId: 'req_12345678',
    description: '  Venue deposit  ',
    amountPaise: 3000000,
    payerName: '  Riya Sharma  ',
    method: 'BANK_TRANSFER',
    paidAt: '2026-12-20T06:30:00.000Z',
  };

  const created = expenseCreateSchema(validPayload);
  assert.equal(created.ok, true);
  if (created.ok) {
    assert.equal(created.data.description, 'Venue deposit');
    assert.equal(created.data.payerName, 'Riya Sharma');
    assert.equal(created.data.amountPaise, 3000000);
  }

  // Reject missing/bad requestId, blank fields, zero/negative/float paise, bad method/date.
  assert.equal(expenseCreateSchema({ ...validPayload, requestId: 'short' }).ok, false);
  assert.equal(expenseCreateSchema({ ...validPayload, description: '   ' }).ok, false);
  assert.equal(expenseCreateSchema({ ...validPayload, payerName: '' }).ok, false);
  assert.equal(expenseCreateSchema({ ...validPayload, amountPaise: 0 }).ok, false);
  assert.equal(expenseCreateSchema({ ...validPayload, amountPaise: -100 }).ok, false);
  assert.equal(expenseCreateSchema({ ...validPayload, amountPaise: 100.5 }).ok, false);
  assert.equal(expenseCreateSchema({ ...validPayload, method: 'CRYPTO' }).ok, false);
  assert.equal(expenseCreateSchema({ ...validPayload, paidAt: '2026-12-20' }).ok, false);

  // Reject unknown fields (e.g. weddingId, budget).
  assert.equal(
    expenseCreateSchema({ ...validPayload, weddingId: '6851a4e50b67b1cd7e203a41' }).ok,
    false,
  );
  assert.equal(expenseCreateSchema({ ...validPayload, budget: 5000000 }).ok, false);

  // Patch requires rev and at least one updated field.
  assert.equal(expensePatchSchema({ amountPaise: 800000 }).ok, false);
  assert.equal(expensePatchSchema({ rev: 0 }).ok, false);
  assert.equal(expensePatchSchema({ rev: -1, amountPaise: 800000 }).ok, false);
  assert.equal(expensePatchSchema({ rev: 0, amountPaise: 800000 }).ok, true);
  assert.equal(expensePatchSchema({ rev: 0, amountPaise: 0 }).ok, false);
  assert.equal(expensePatchSchema({ rev: 0, budget: 100 }).ok, false);

  // Delete requires rev and confirm: true.
  assert.equal(expenseDeleteSchema({ rev: 0, confirm: true }).ok, true);
  assert.equal(expenseDeleteSchema({ rev: 0, confirm: false }).ok, false);
  assert.equal(expenseDeleteSchema({ rev: 0 }).ok, false);
  assert.equal(expenseDeleteSchema({ rev: 0, confirm: true, extra: true }).ok, false);
});

test('expense cursor encoding and list query schema validate pagination and filters', () => {
  const id = '6851a4e50b67b1cd7e203a41';
  const paidAt = new Date('2026-12-20T06:30:00.000Z');
  const cursor = encodeExpenseCursor(paidAt, id);

  const decoded = decodeExpenseCursor(cursor);
  assert.ok(decoded);
  assert.equal(decoded.id, id);
  assert.equal(decoded.paidAt.toISOString(), paidAt.toISOString());

  assert.equal(decodeExpenseCursor('not-valid-cursor'), null);
  assert.equal(
    decodeExpenseCursor(Buffer.from(JSON.stringify({ paidAt: 'bad', id })).toString('base64url')),
    null,
  );

  const defaultQuery = expenseListQuerySchema(new URLSearchParams());
  assert.equal(defaultQuery.ok, true);
  if (defaultQuery.ok) {
    assert.equal(defaultQuery.limit, 25);
    assert.equal(defaultQuery.cursor, undefined);
    assert.equal(defaultQuery.method, undefined);
  }

  const filtered = expenseListQuerySchema(
    new URLSearchParams({ limit: '10', method: 'UPI', cursor }),
  );
  assert.equal(filtered.ok, true);
  if (filtered.ok) {
    assert.equal(filtered.limit, 10);
    assert.equal(filtered.method, 'UPI');
    assert.equal(filtered.cursor?.id, id);
  }

  assert.equal(expenseListQuerySchema(new URLSearchParams({ limit: '0' })).ok, false);
  assert.equal(expenseListQuerySchema(new URLSearchParams({ limit: '101' })).ok, false);
  assert.equal(expenseListQuerySchema(new URLSearchParams({ limit: '1.5' })).ok, false);
  assert.equal(expenseListQuerySchema(new URLSearchParams({ method: 'CHEQUE' })).ok, false);
  assert.equal(expenseListQuerySchema(new URLSearchParams({ cursor: 'broken' })).ok, false);
  assert.equal(expenseListQuerySchema(new URLSearchParams({ budget: '1' })).ok, false);
});
