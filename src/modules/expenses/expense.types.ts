export const paymentMethods = ['UPI', 'CASH', 'BANK_TRANSFER', 'CARD', 'OTHER'] as const;
export type PaymentMethod = (typeof paymentMethods)[number];

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  UPI: 'UPI',
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank transfer',
  CARD: 'Card',
  OTHER: 'Other',
};

export type ExpenseItem = {
  id: string;
  description: string;
  amountPaise: number;
  payerName: string;
  method: PaymentMethod;
  paidAt: string;
  requestId: string;
  rev: number;
};

export type ExpenseListData = {
  items: ExpenseItem[];
  nextCursor: string | null;
  totalPaise: number;
  paymentCount: number;
  timeZone: string;
};

export type ExpenseCreateInput = {
  requestId: string;
  description: string;
  amountPaise: number;
  payerName: string;
  method: PaymentMethod;
  paidAt: Date;
};

export type ExpensePatchInput = {
  rev: number;
  description?: string;
  amountPaise?: number;
  payerName?: string;
  method?: PaymentMethod;
  paidAt?: Date;
};

export type ExpenseFailure = {
  ok: false;
  status: 400 | 401 | 403 | 404 | 409 | 429;
  code: string;
  message: string;
  currentRev?: number;
  fields?: string[];
};

export type ExpenseServiceResult<T> = { ok: true; data: T } | ExpenseFailure;
