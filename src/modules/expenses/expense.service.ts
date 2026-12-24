import 'server-only';
import {
  aggregateExpenseTotals,
  deleteExpenseAtomic,
  findExpenseByRequestId,
  findExpenseRevision,
  findExpensesPage,
  insertExpense,
  updateExpenseAtomic,
  type StoredExpense,
} from '@/modules/expenses/expense.repository';
import {
  encodeExpenseCursor,
  expenseCreateSchema,
  expenseDeleteSchema,
  expenseListQuerySchema,
  expensePatchSchema,
  validExpenseId,
} from '@/modules/expenses/expense.schema';
import type {
  ExpenseCreateInput,
  ExpenseFailure,
  ExpenseItem,
  ExpenseListData,
  ExpenseServiceResult,
} from '@/modules/expenses/expense.types';
import { readWedding } from '@/modules/onboarding/onboarding.repository';
import type { TeamAccount } from '@/server/auth/session';

async function resolveWeddingScope(account: TeamAccount) {
  if (!account.membership) {
    return {
      ok: false as const,
      status: 403 as const,
      code: 'WEDDING_REQUIRED',
      message: 'Complete wedding setup with a verified account to manage expenses.',
    };
  }
  const wedding = await readWedding(account.membership.weddingId);
  if (!wedding) {
    return {
      ok: false as const,
      status: 404 as const,
      code: 'NOT_FOUND',
      message: 'Wedding workspace is unavailable.',
    };
  }
  return {
    ok: true as const,
    weddingId: account.membership.weddingId,
    timeZone: wedding.timeZone,
  };
}

function toExpenseItem(expense: StoredExpense): ExpenseItem {
  return {
    id: expense.id,
    description: expense.description,
    amountPaise: expense.amountPaise,
    payerName: expense.payerName,
    method: expense.method,
    paidAt: expense.paidAt.toISOString(),
    requestId: expense.requestId,
    rev: expense.rev,
  };
}

function sameCreatePayload(existing: StoredExpense, input: ExpenseCreateInput) {
  return (
    existing.description === input.description &&
    existing.amountPaise === input.amountPaise &&
    existing.payerName === input.payerName &&
    existing.method === input.method &&
    existing.paidAt.getTime() === input.paidAt.getTime()
  );
}

export async function listExpenses(
  account: TeamAccount,
  params: URLSearchParams = new URLSearchParams(),
): Promise<ExpenseServiceResult<ExpenseListData>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = expenseListQuerySchema(params);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const [page, totals] = await Promise.all([
    findExpensesPage(scope.weddingId, {
      limit: parsed.limit,
      ...(parsed.cursor && { cursor: parsed.cursor }),
      ...(parsed.method && { method: parsed.method }),
    }),
    aggregateExpenseTotals(scope.weddingId),
  ]);

  const last = page.rows.at(-1);
  const nextCursor = page.hasMore && last ? encodeExpenseCursor(last.paidAt, last.id) : null;

  return {
    ok: true,
    data: {
      items: page.rows.map(toExpenseItem),
      nextCursor,
      totalPaise: totals.totalPaise,
      paymentCount: totals.paymentCount,
      timeZone: scope.timeZone,
    },
  };
}

export async function createExpense(
  account: TeamAccount,
  body: Record<string, unknown>,
): Promise<
  | {
      ok: true;
      status: 200 | 201;
      data: { expense: ExpenseItem; totalPaise: number; paymentCount: number };
    }
  | ExpenseFailure
> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = expenseCreateSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const existing = await findExpenseByRequestId(scope.weddingId, parsed.data.requestId);
  if (existing) {
    if (!sameCreatePayload(existing, parsed.data)) {
      return {
        ok: false,
        status: 409,
        code: 'REQUEST_CONFLICT',
        message: 'This payment request key was already used with different details.',
      };
    }
    const totals = await aggregateExpenseTotals(scope.weddingId);
    return {
      ok: true,
      status: 200,
      data: {
        expense: toExpenseItem(existing),
        totalPaise: totals.totalPaise,
        paymentCount: totals.paymentCount,
      },
    };
  }

  const inserted = await insertExpense(scope.weddingId, parsed.data);
  if (!inserted) {
    // Handle concurrent duplicate POST on unique (weddingId, requestId) index.
    const raced = await findExpenseByRequestId(scope.weddingId, parsed.data.requestId);
    if (!raced || !sameCreatePayload(raced, parsed.data)) {
      return {
        ok: false,
        status: 409,
        code: 'REQUEST_CONFLICT',
        message: 'This payment request key was already used with different details.',
      };
    }
    const totals = await aggregateExpenseTotals(scope.weddingId);
    return {
      ok: true,
      status: 200,
      data: {
        expense: toExpenseItem(raced),
        totalPaise: totals.totalPaise,
        paymentCount: totals.paymentCount,
      },
    };
  }

  const totals = await aggregateExpenseTotals(scope.weddingId);
  return {
    ok: true,
    status: 201,
    data: {
      expense: toExpenseItem(inserted),
      totalPaise: totals.totalPaise,
      paymentCount: totals.paymentCount,
    },
  };
}

export async function updateExpense(
  account: TeamAccount,
  expenseId: string,
  body: Record<string, unknown>,
): Promise<
  ExpenseServiceResult<{ expense: ExpenseItem; totalPaise: number; paymentCount: number }>
> {
  if (!validExpenseId(expenseId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid payment identifier.' };
  }
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = expensePatchSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const current = await findExpenseRevision(scope.weddingId, expenseId);
  if (!current) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Payment record not found.' };
  }
  if (current.rev !== parsed.data.rev) {
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      currentRev: current.rev,
      message: 'This payment changed elsewhere. Refresh and try again.',
    };
  }

  const set: Record<string, unknown> = {};
  if (parsed.data.description !== undefined) set.description = parsed.data.description;
  if (parsed.data.amountPaise !== undefined) set.amountPaise = parsed.data.amountPaise;
  if (parsed.data.payerName !== undefined) set.payerName = parsed.data.payerName;
  if (parsed.data.method !== undefined) set.method = parsed.data.method;
  if (parsed.data.paidAt !== undefined) set.paidAt = parsed.data.paidAt;

  const updated = await updateExpenseAtomic(scope.weddingId, expenseId, parsed.data.rev, set);
  if (!updated) {
    const latest = await findExpenseRevision(scope.weddingId, expenseId);
    if (!latest) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Payment record not found.' };
    }
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      currentRev: latest.rev,
      message: 'This payment changed elsewhere. Refresh and try again.',
    };
  }

  const totals = await aggregateExpenseTotals(scope.weddingId);
  return {
    ok: true,
    data: {
      expense: toExpenseItem(updated),
      totalPaise: totals.totalPaise,
      paymentCount: totals.paymentCount,
    },
  };
}

export async function removeExpense(
  account: TeamAccount,
  expenseId: string,
  body: Record<string, unknown>,
): Promise<ExpenseServiceResult<{ totalPaise: number; paymentCount: number }>> {
  if (!validExpenseId(expenseId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid payment identifier.' };
  }
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = expenseDeleteSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const current = await findExpenseRevision(scope.weddingId, expenseId);
  if (!current) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Payment record not found.' };
  }
  if (current.rev !== parsed.rev) {
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      currentRev: current.rev,
      message: 'This payment changed elsewhere. Refresh and try again.',
    };
  }

  const deleted = await deleteExpenseAtomic(scope.weddingId, expenseId, parsed.rev);
  if (!deleted) {
    const latest = await findExpenseRevision(scope.weddingId, expenseId);
    if (!latest) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Payment record not found.' };
    }
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      currentRev: latest.rev,
      message: 'This payment changed elsewhere. Refresh and try again.',
    };
  }

  const totals = await aggregateExpenseTotals(scope.weddingId);
  return { ok: true, data: totals };
}
