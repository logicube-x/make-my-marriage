import 'server-only';
import { Types } from 'mongoose';
import { Expense } from '@/modules/expenses/expense.model';
import type { ExpenseCreateInput, PaymentMethod } from '@/modules/expenses/expense.types';
import { connectMongoDB } from '@/server/mongodb';

export type StoredExpense = {
  id: string;
  description: string;
  amountPaise: number;
  payerName: string;
  method: PaymentMethod;
  paidAt: Date;
  requestId: string;
  rev: number;
};

function mapExpense(doc: {
  _id: { toString(): string };
  description: string;
  amountPaise: number;
  payerName: string;
  method: PaymentMethod;
  paidAt: Date;
  requestId: string;
  rev: number;
}): StoredExpense {
  return {
    id: doc._id.toString(),
    description: doc.description,
    amountPaise: doc.amountPaise,
    payerName: doc.payerName,
    method: doc.method,
    paidAt: doc.paidAt,
    requestId: doc.requestId,
    rev: doc.rev,
  };
}

export async function findExpensesPage(
  weddingId: string,
  options: {
    limit: number;
    cursor?: { paidAt: Date; id: string };
    method?: PaymentMethod;
  },
): Promise<{ rows: StoredExpense[]; hasMore: boolean }> {
  await connectMongoDB();
  const query: Record<string, unknown> = { weddingId };
  if (options.method) query.method = options.method;
  if (options.cursor) {
    query.$or = [
      { paidAt: { $lt: options.cursor.paidAt } },
      {
        paidAt: options.cursor.paidAt,
        _id: { $lt: new Types.ObjectId(options.cursor.id) },
      },
    ];
  }

  const docs = await Expense.find(query)
    .select('description amountPaise payerName method paidAt requestId rev')
    .sort({ paidAt: -1, _id: -1 })
    .limit(options.limit + 1)
    .lean();

  const hasMore = docs.length > options.limit;
  const sliced = hasMore ? docs.slice(0, options.limit) : docs;
  return { rows: sliced.map(mapExpense), hasMore };
}

export async function aggregateExpenseTotals(
  weddingId: string,
): Promise<{ totalPaise: number; paymentCount: number }> {
  await connectMongoDB();
  const rows = await Expense.aggregate<{ totalPaise: number; paymentCount: number }>([
    { $match: { weddingId: new Types.ObjectId(weddingId) } },
    {
      $group: {
        _id: null,
        totalPaise: { $sum: '$amountPaise' },
        paymentCount: { $sum: 1 },
      },
    },
  ]);
  return {
    totalPaise: rows[0]?.totalPaise ?? 0,
    paymentCount: rows[0]?.paymentCount ?? 0,
  };
}

export async function findExpenseByRequestId(
  weddingId: string,
  requestId: string,
): Promise<StoredExpense | null> {
  await connectMongoDB();
  const doc = await Expense.findOne({ weddingId, requestId })
    .select('description amountPaise payerName method paidAt requestId rev')
    .lean();
  return doc ? mapExpense(doc) : null;
}

export async function findExpenseRevision(
  weddingId: string,
  expenseId: string,
): Promise<{ rev: number } | null> {
  await connectMongoDB();
  const doc = await Expense.findOne({ _id: expenseId, weddingId }).select('rev').lean();
  return doc ? { rev: doc.rev } : null;
}

export async function insertExpense(
  weddingId: string,
  input: ExpenseCreateInput,
): Promise<StoredExpense | null> {
  await connectMongoDB();
  try {
    const created = await Expense.create({
      weddingId,
      ...input,
      rev: 0,
    });
    return mapExpense(created);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 11000) return null;
    throw error;
  }
}

export async function updateExpenseAtomic(
  weddingId: string,
  expenseId: string,
  expectedRev: number,
  set: Record<string, unknown>,
): Promise<StoredExpense | null> {
  await connectMongoDB();
  const updated = await Expense.findOneAndUpdate(
    { _id: expenseId, weddingId, rev: expectedRev },
    { $set: set, $inc: { rev: 1 } },
    { returnDocument: 'after', runValidators: true },
  )
    .select('description amountPaise payerName method paidAt requestId rev')
    .lean();
  return updated ? mapExpense(updated) : null;
}

export async function deleteExpenseAtomic(
  weddingId: string,
  expenseId: string,
  expectedRev: number,
): Promise<boolean> {
  await connectMongoDB();
  const result = await Expense.deleteOne({ _id: expenseId, weddingId, rev: expectedRev });
  return result.deletedCount === 1;
}
