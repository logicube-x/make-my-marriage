import {
  paymentMethods,
  type ExpenseCreateInput,
  type ExpensePatchInput,
  type PaymentMethod,
} from '@/modules/expenses/expense.types';

const objectIdPattern = /^[a-f0-9]{24}$/;
const requestIdPattern = /^[A-Za-z0-9_-]{8,100}$/;
const isoUtcPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const controlChars = /\p{Cc}/u;

const createKeys = new Set([
  'requestId',
  'description',
  'amountPaise',
  'payerName',
  'method',
  'paidAt',
]);
const patchKeys = new Set(['rev', 'description', 'amountPaise', 'payerName', 'method', 'paidAt']);
const filterKeys = new Set(['limit', 'cursor', 'method']);

export function validExpenseId(value: unknown): value is string {
  return typeof value === 'string' && objectIdPattern.test(value);
}

function cleanText(value: unknown, maxLength: number) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength || controlChars.test(trimmed)) return undefined;
  return trimmed;
}

function parseUtcInstant(value: unknown): Date | null {
  if (typeof value !== 'string' || !isoUtcPattern.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function expenseCreateSchema(
  body: Record<string, unknown>,
): { ok: true; data: ExpenseCreateInput } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => !createKeys.has(key));
  if (unknown.length) {
    return { ok: false, message: 'Remove unsupported fields before saving.', fields: unknown };
  }

  if (typeof body.requestId !== 'string' || !requestIdPattern.test(body.requestId)) {
    return { ok: false, message: 'A valid payment request ID is required.', fields: ['requestId'] };
  }

  const description = cleanText(body.description, 160);
  if (!description) {
    return {
      ok: false,
      message: 'Enter an expense description (up to 160 characters).',
      fields: ['description'],
    };
  }

  if (
    typeof body.amountPaise !== 'number' ||
    !Number.isSafeInteger(body.amountPaise) ||
    body.amountPaise < 1
  ) {
    return {
      ok: false,
      message: 'Enter a valid amount greater than zero.',
      fields: ['amountPaise'],
    };
  }

  const payerName = cleanText(body.payerName, 100);
  if (!payerName) {
    return {
      ok: false,
      message: 'Enter who paid (up to 100 characters).',
      fields: ['payerName'],
    };
  }

  if (typeof body.method !== 'string' || !paymentMethods.includes(body.method as PaymentMethod)) {
    return { ok: false, message: 'Choose a valid payment method.', fields: ['method'] };
  }

  const paidAt = parseUtcInstant(body.paidAt);
  if (!paidAt) {
    return { ok: false, message: 'Enter a valid payment date.', fields: ['paidAt'] };
  }

  return {
    ok: true,
    data: {
      requestId: body.requestId,
      description,
      amountPaise: body.amountPaise,
      payerName,
      method: body.method as PaymentMethod,
      paidAt,
    },
  };
}

export function expensePatchSchema(
  body: Record<string, unknown>,
): { ok: true; data: ExpensePatchInput } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => !patchKeys.has(key));
  if (unknown.length) {
    return { ok: false, message: 'Remove unsupported fields before saving.', fields: unknown };
  }

  if (typeof body.rev !== 'number' || !Number.isSafeInteger(body.rev) || body.rev < 0) {
    return { ok: false, message: 'A valid revision number is required.', fields: ['rev'] };
  }

  const data: ExpensePatchInput = { rev: body.rev };
  let changed = false;

  if ('description' in body) {
    const description = cleanText(body.description, 160);
    if (!description) {
      return {
        ok: false,
        message: 'Enter an expense description (up to 160 characters).',
        fields: ['description'],
      };
    }
    data.description = description;
    changed = true;
  }

  if ('amountPaise' in body) {
    if (
      typeof body.amountPaise !== 'number' ||
      !Number.isSafeInteger(body.amountPaise) ||
      body.amountPaise < 1
    ) {
      return {
        ok: false,
        message: 'Enter a valid amount greater than zero.',
        fields: ['amountPaise'],
      };
    }
    data.amountPaise = body.amountPaise;
    changed = true;
  }

  if ('payerName' in body) {
    const payerName = cleanText(body.payerName, 100);
    if (!payerName) {
      return {
        ok: false,
        message: 'Enter who paid (up to 100 characters).',
        fields: ['payerName'],
      };
    }
    data.payerName = payerName;
    changed = true;
  }

  if ('method' in body) {
    if (typeof body.method !== 'string' || !paymentMethods.includes(body.method as PaymentMethod)) {
      return { ok: false, message: 'Choose a valid payment method.', fields: ['method'] };
    }
    data.method = body.method as PaymentMethod;
    changed = true;
  }

  if ('paidAt' in body) {
    const paidAt = parseUtcInstant(body.paidAt);
    if (!paidAt) {
      return { ok: false, message: 'Enter a valid payment date.', fields: ['paidAt'] };
    }
    data.paidAt = paidAt;
    changed = true;
  }

  if (!changed) {
    return { ok: false, message: 'Provide at least one field to update.', fields: [] };
  }

  return { ok: true, data };
}

export function expenseDeleteSchema(
  body: Record<string, unknown>,
): { ok: true; rev: number } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => key !== 'rev' && key !== 'confirm');
  if (unknown.length) {
    return { ok: false, message: 'Unsupported fields in delete request.', fields: unknown };
  }
  if (typeof body.rev !== 'number' || !Number.isSafeInteger(body.rev) || body.rev < 0) {
    return { ok: false, message: 'A valid revision number is required.', fields: ['rev'] };
  }
  if (body.confirm !== true) {
    return {
      ok: false,
      message: 'Confirm deletion before removing this payment.',
      fields: ['confirm'],
    };
  }
  return { ok: true, rev: body.rev };
}

export function encodeExpenseCursor(paidAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ paidAt: paidAt.toISOString(), id })).toString('base64url');
}

export function decodeExpenseCursor(cursor: string): { paidAt: Date; id: string } | null {
  try {
    const raw = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      paidAt?: unknown;
      id?: unknown;
    };
    const paidAt = parseUtcInstant(raw.paidAt);
    if (!paidAt || !validExpenseId(raw.id)) return null;
    return { paidAt, id: raw.id };
  } catch {
    return null;
  }
}

export function expenseListQuerySchema(params: URLSearchParams):
  | {
      ok: true;
      limit: number;
      cursor?: { paidAt: Date; id: string };
      method?: PaymentMethod;
    }
  | { ok: false; message: string; fields: string[] } {
  for (const key of params.keys()) {
    if (!filterKeys.has(key)) {
      return { ok: false, message: 'Unsupported query parameter.', fields: [key] };
    }
  }

  let limit = 25;
  const rawLimit = params.get('limit');
  if (rawLimit !== null) {
    const parsed = Number(rawLimit);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 100) {
      return { ok: false, message: 'Limit must be between 1 and 100.', fields: ['limit'] };
    }
    limit = parsed;
  }

  let cursor: { paidAt: Date; id: string } | undefined;
  const rawCursor = params.get('cursor');
  if (rawCursor) {
    const decoded = decodeExpenseCursor(rawCursor);
    if (!decoded) {
      return { ok: false, message: 'Invalid pagination cursor.', fields: ['cursor'] };
    }
    cursor = decoded;
  }

  let method: PaymentMethod | undefined;
  const rawMethod = params.get('method');
  if (rawMethod) {
    if (!paymentMethods.includes(rawMethod as PaymentMethod)) {
      return { ok: false, message: 'Invalid payment method filter.', fields: ['method'] };
    }
    method = rawMethod as PaymentMethod;
  }

  return {
    ok: true,
    limit,
    ...(cursor && { cursor }),
    ...(method && { method }),
  };
}
