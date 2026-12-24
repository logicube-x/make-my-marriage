'use client';

import { useEffect, useRef, useState } from 'react';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import { computeStartsAt } from '@/modules/events/event-time';
import {
  formatPaiseForInput,
  localDateInputValue,
  parseInrToPaise,
} from '@/modules/expenses/expense-currency';
import {
  paymentMethodLabels,
  paymentMethods,
  type ExpenseItem,
  type PaymentMethod,
} from '@/modules/expenses/expense.types';

export function ExpenseDrawer({
  open,
  mode,
  expense,
  timeZone,
  onClose,
  onSaved,
  onRefreshConflict,
}: {
  open: boolean;
  mode: 'create' | 'edit';
  expense?: ExpenseItem | undefined;
  timeZone: string;
  onClose: () => void;
  onSaved: (payload: { expense: ExpenseItem; totalPaise: number; paymentCount: number }) => void;
  onRefreshConflict: () => Promise<boolean>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const descRef = useRef<HTMLInputElement>(null);

  const [requestId, setRequestId] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [payerName, setPayerName] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('UPI');
  const [paidDate, setPaidDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; conflict?: boolean } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setRequestId(expense?.requestId ?? crypto.randomUUID());
      setDescription(expense?.description ?? '');
      setAmount(expense ? formatPaiseForInput(expense.amountPaise) : '');
      setPayerName(expense?.payerName ?? '');
      setMethod(expense?.method ?? 'UPI');
      setPaidDate(
        expense
          ? localDateInputValue(expense.paidAt, timeZone)
          : new Intl.DateTimeFormat('sv-SE', { timeZone }).format(Date.now()),
      );
      setError(null);
      if (!dialog.open) dialog.showModal();
      window.setTimeout(() => descRef.current?.focus(), 0);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, expense, timeZone]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      setError({ message: 'Enter an expense description.' });
      descRef.current?.focus();
      return;
    }

    const amountPaise = parseInrToPaise(amount);
    if (!amountPaise) {
      setError({
        message: 'Enter a positive INR amount (up to 2 decimal places, e.g. 8500 or 8500.50).',
      });
      return;
    }

    const trimmedPayer = payerName.trim();
    if (!trimmedPayer) {
      setError({ message: 'Enter who paid this expense.' });
      return;
    }

    const paidAtDate = computeStartsAt(paidDate, '00:00', timeZone);
    if (!paidAtDate) {
      setError({ message: 'Enter a valid payment date.' });
      return;
    }

    setSaving(true);
    try {
      const csrf = await teamCsrfToken();
      const isEdit = mode === 'edit' && expense;
      const body = isEdit
        ? {
            rev: expense.rev,
            description: trimmedDesc,
            amountPaise,
            payerName: trimmedPayer,
            method,
            paidAt: paidAtDate.toISOString(),
          }
        : {
            requestId,
            description: trimmedDesc,
            amountPaise,
            payerName: trimmedPayer,
            method,
            paidAt: paidAtDate.toISOString(),
          };

      const response = await fetch(isEdit ? `/api/v1/expenses/${expense.id}` : '/api/v1/expenses', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify(body),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        data?: { expense?: ExpenseItem; totalPaise?: number; paymentCount?: number };
        error?: { code?: string; message?: string };
      };

      if (
        !response.ok ||
        !payload.data?.expense ||
        payload.data.totalPaise === undefined ||
        payload.data.paymentCount === undefined
      ) {
        setError({
          message: payload.error?.message ?? 'Could not save the payment. Please try again.',
          conflict: response.status === 409 || payload.error?.code === 'REV_CONFLICT',
        });
        return;
      }

      onSaved({
        expense: payload.data.expense,
        totalPaise: payload.data.totalPaise,
        paymentCount: payload.data.paymentCount,
      });
      onClose();
    } catch {
      setError({
        message: 'Connection interrupted. Your payment details are safe — retry to submit safely.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="expense-drawer-title"
      onCancel={(e) => {
        if (saving) e.preventDefault();
        else onClose();
      }}
      onClose={onClose}
      className="fixed inset-0 m-auto max-h-[92dvh] w-[min(34rem,calc(100%-1.5rem))] overflow-y-auto rounded-2xl border border-outline-variant bg-surface p-0 text-on-surface shadow-dashboard backdrop:bg-primary/40 sm:mr-0 sm:ml-auto sm:h-dvh sm:max-h-dvh sm:w-[min(32rem,100%)] sm:rounded-r-none"
    >
      <div className="flex min-h-full flex-col">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-outline-variant bg-white px-5 py-4 sm:px-6">
          <div>
            <p className="text-label-sm tracking-wider text-secondary uppercase">
              {mode === 'edit' ? 'Edit payment' : 'Record payment'}
            </p>
            <h2 id="expense-drawer-title" className="font-display text-headline-md text-primary">
              {mode === 'edit' ? 'Update expense' : 'Add payment'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="grid size-10 cursor-pointer place-items-center rounded-xl border border-outline-variant text-on-surface-variant hover:bg-surface-container-low disabled:opacity-50"
          >
            <span aria-hidden="true" className="symbol text-[20px]">
              close
            </span>
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-error/30 bg-error-container/60 p-3.5 text-body-sm text-on-error-container"
            >
              <p>{error.message}</p>
              {error.conflict && (
                <button
                  type="button"
                  onClick={async () => {
                    const refreshed = await onRefreshConflict();
                    if (refreshed) {
                      onClose();
                    } else {
                      setError({
                        message:
                          'Could not refresh expenses. Your changes are still here — please try again.',
                        conflict: true,
                      });
                    }
                  }}
                  className="mt-2 cursor-pointer text-label-lg underline underline-offset-4"
                >
                  Refresh expenses
                </button>
              )}
            </div>
          )}

          <fieldset disabled={saving} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg text-primary">
                Expense description <span className="text-error">*</span>
              </span>
              <input
                ref={descRef}
                type="text"
                required
                maxLength={160}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Venue deposit"
                className="min-h-11 rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md outline-none focus:border-primary-container"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg text-primary">
                Amount (INR) <span className="text-error">*</span>
              </span>
              <input
                type="text"
                inputMode="decimal"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 8500 or 8500.50"
                className="min-h-11 rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md tabular-nums outline-none focus:border-primary-container"
              />
              <span className="text-body-sm text-on-surface-variant">
                Only completed actual payments. Stored in exact integer paise.
              </span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg text-primary">
                Paid by <span className="text-error">*</span>
              </span>
              <input
                type="text"
                required
                maxLength={100}
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                placeholder="e.g. Riya"
                className="min-h-11 rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md outline-none focus:border-primary-container"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-label-lg text-primary">Payment method</span>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                  className="min-h-11 rounded-xl border border-outline-variant bg-white px-3 py-2 text-body-md outline-none focus:border-primary-container"
                >
                  {paymentMethods.map((item) => (
                    <option key={item} value={item}>
                      {paymentMethodLabels[item]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-label-lg text-primary">
                  Payment date <span className="text-error">*</span>
                </span>
                <input
                  type="date"
                  required
                  value={paidDate}
                  onChange={(e) => setPaidDate(e.target.value)}
                  className="min-h-11 rounded-xl border border-outline-variant bg-white px-3 py-2 text-body-md outline-none focus:border-primary-container"
                />
              </label>
            </div>
          </fieldset>

          <div className="mt-auto flex flex-wrap justify-end gap-3 border-t border-outline-variant pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-white px-5 py-2.5 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save payment'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
