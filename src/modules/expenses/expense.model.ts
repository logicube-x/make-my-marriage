import 'server-only';
import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';
import { paymentMethods } from '@/modules/expenses/expense.types';

const expenseSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true },
    description: { type: String, required: true, trim: true, maxlength: 160 },
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },
    payerName: { type: String, required: true, trim: true, maxlength: 100 },
    method: { type: String, enum: paymentMethods, required: true },
    paidAt: { type: Date, required: true },
    requestId: { type: String, required: true, trim: true, maxlength: 100 },
    rev: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
      validate: Number.isSafeInteger,
    },
  },
  { timestamps: true, collection: 'expenses' },
);

export type ExpenseRecord = InferSchemaType<typeof expenseSchema>;
export const Expense: Model<ExpenseRecord> =
  (mongoose.models.Expense as Model<ExpenseRecord> | undefined) ??
  model<ExpenseRecord>('Expense', expenseSchema);
