'use client';

import Link from 'next/link';
import { AdminDayModeLink } from '@/components/admin-day-mode-link';
import { AvatarBadge } from '@/components/avatar-badge';
import { LiveStreamIcon } from '@/components/live-stream-icon';
import { useEffect, useRef, useState } from 'react';
import { buildCsv, downloadCsvFile } from '@/lib/csv';
import { safeFileSlug } from '@/lib/share';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import { ExpenseDrawer } from '@/modules/expenses/components/expense-drawer';
import { formatPaidDate, formatPaiseInr } from '@/modules/expenses/expense-currency';
import {
  paymentMethodLabels,
  paymentMethods,
  type ExpenseItem,
  type ExpenseListData,
  type PaymentMethod,
} from '@/modules/expenses/expense.types';

const navItems = [
  { icon: 'dashboard', label: 'Overview', href: '/onboarding', active: false },
  { icon: 'event', label: 'Events', href: '/events', active: false },
  { icon: 'check_circle', label: 'Tasks', href: '/tasks', active: false },
  { icon: 'payments', label: 'Expenses', href: '/expenses', active: true },
  { icon: 'storefront', label: 'Vendors', href: '/vendors', active: false },
  { icon: 'group', label: 'Guest Management', href: '/guests', active: false },
  { icon: 'mail', label: 'Invitations', href: '/invitations', active: false },
  { icon: 'language', label: 'Wedding Website', href: '/website', active: false },
  { icon: 'photo_library', label: 'Photo Gallery', href: '/gallery', active: false },
  { icon: 'live_tv', label: 'Live Streaming', href: '/live-streaming', active: false },
  { icon: 'diversity_3', label: 'Team Members', href: '/team', active: false },
] as const;

function ConfirmDeleteExpenseDialog({
  expense,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  expense: ExpenseItem | null;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (expense) {
      if (!dialog.open) dialog.showModal();
      cancelRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [expense]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="delete-expense-title"
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else onCancel();
      }}
      onClose={() => {
        if (!busy && expense) onCancel();
      }}
      className="fixed inset-0 m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl border border-outline-variant bg-white p-6 text-on-surface shadow-dashboard backdrop:bg-primary/40"
    >
      <h2 id="delete-expense-title" className="font-display text-headline-md text-primary">
        Delete payment?
      </h2>
      {expense && (
        <p className="mt-2 text-body-md text-on-surface-variant">
          Remove <strong>{expense.description}</strong> ({formatPaiseInr(expense.amountPaise)})?
          This reduces Total paid immediately.
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-error/30 bg-error-container/60 p-3 text-body-sm text-on-error-container"
        >
          {error}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <button
          ref={cancelRef}
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="min-h-10 cursor-pointer rounded-xl border border-outline-variant px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className="min-h-10 cursor-pointer rounded-xl bg-error px-4 py-2 text-label-lg text-white disabled:opacity-60"
        >
          {busy ? 'Deleting…' : 'Delete payment'}
        </button>
      </div>
    </dialog>
  );
}

export function ExpensesView({
  fullName,
  weddingName,
  weddingDateLabel,
  initials,
  weddingAvatarUrl,
  userAvatarUrl,
  initialData,
  localOnly,
  showDayMode = false,
}: {
  fullName: string;
  weddingName: string;
  weddingDateLabel: string;
  initials: string;
  weddingAvatarUrl?: string | null;
  userAvatarUrl?: string | null;
  initialData: ExpenseListData;
  localOnly: boolean;
  showDayMode?: boolean;
}) {
  const [items, setItems] = useState<ExpenseItem[]>(initialData.items);
  const [nextCursor, setNextCursor] = useState<string | null>(initialData.nextCursor);
  const [totalPaise, setTotalPaise] = useState(initialData.totalPaise);
  const [paymentCount, setPaymentCount] = useState(initialData.paymentCount);
  const [methodFilter, setMethodFilter] = useState<'' | PaymentMethod>('');
  const [loadingList, setLoadingList] = useState(false);

  const [drawer, setDrawer] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    expense?: ExpenseItem | undefined;
  }>({ open: false, mode: 'create' });

  const [deleting, setDeleting] = useState<ExpenseItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [pageError, setPageError] = useState('');

  function handleExportCsv() {
    const headers = ['Date', 'Description', 'Paid by', 'Payment method', 'Amount (INR)'];
    const rows = items.map((expense) => [
      expense.paidAt ?? '',
      expense.description,
      expense.payerName,
      paymentMethodLabels[expense.method],
      (expense.amountPaise / 100).toFixed(2),
    ]);
    rows.push([
      '',
      'Total shown',
      '',
      '',
      (items.reduce((sum, e) => sum + e.amountPaise, 0) / 100).toFixed(2),
    ]);
    downloadCsvFile(`${safeFileSlug(weddingName)}-expenses.csv`, buildCsv(headers, rows));
  }

  async function fetchExpenses(options?: {
    method?: '' | PaymentMethod;
    cursor?: string | null;
    append?: boolean;
  }): Promise<boolean> {
    const activeMethod = options?.method !== undefined ? options.method : methodFilter;
    const params = new URLSearchParams();
    if (activeMethod) params.set('method', activeMethod);
    if (options?.cursor) params.set('cursor', options.cursor);

    setLoadingList(true);
    try {
      const response = await fetch(`/api/v1/expenses${params.size ? `?${params}` : ''}`, {
        cache: 'no-store',
      });
      if (!response.ok) {
        setPageError('Could not load expenses. Please try again.');
        return false;
      }
      const payload = (await response.json()) as { data?: ExpenseListData };
      if (!payload.data) return false;
      setItems((current) =>
        options?.append ? [...current, ...payload.data!.items] : payload.data!.items,
      );
      setNextCursor(payload.data.nextCursor);
      setTotalPaise(payload.data.totalPaise);
      setPaymentCount(payload.data.paymentCount);
      setPageError('');
      return true;
    } catch {
      setPageError('Could not refresh expenses. Please check your connection.');
      return false;
    } finally {
      setLoadingList(false);
    }
  }

  async function selectMethod(next: '' | PaymentMethod) {
    setMethodFilter(next);
    await fetchExpenses({ method: next });
  }

  function handleSaved(saved: { expense: ExpenseItem; totalPaise: number; paymentCount: number }) {
    setTotalPaise(saved.totalPaise);
    setPaymentCount(saved.paymentCount);
    setItems((current) => {
      if (methodFilter && saved.expense.method !== methodFilter) {
        return current.filter((item) => item.id !== saved.expense.id);
      }
      const exists = current.some((item) => item.id === saved.expense.id);
      const next = exists
        ? current.map((item) => (item.id === saved.expense.id ? saved.expense : item))
        : [saved.expense, ...current];
      return next.sort((a, b) => {
        const dateCmp = b.paidAt.localeCompare(a.paidAt);
        return dateCmp !== 0 ? dateCmp : b.id.localeCompare(a.id);
      });
    });
    setFeedback(`Saved "${saved.expense.description}".`);
    setPageError('');
  }

  async function confirmDelete() {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch(`/api/v1/expenses/${deleting.id}`, {
        method: 'DELETE',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify({ rev: deleting.rev, confirm: true }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        const message = payload.error?.message ?? 'Could not delete the payment.';
        setDeleteError(message);
        if (response.status === 409) {
          const refreshed = await fetchExpenses();
          if (refreshed) {
            setPageError(message);
            setDeleting(null);
            setDeleteError('');
          }
        }
        return;
      }
      const removedId = deleting.id;
      const removedDesc = deleting.description;
      const removedPaise = deleting.amountPaise;
      setItems((current) => current.filter((item) => item.id !== removedId));
      setTotalPaise((current) => Math.max(0, current - removedPaise));
      setPaymentCount((current) => Math.max(0, current - 1));
      setDeleting(null);
      setDeleteError('');
      setFeedback(`Deleted "${removedDesc}".`);
      void fetchExpenses();
    } catch {
      setDeleteError('Connection failed while deleting the payment.');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh bg-surface text-on-surface">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 overflow-y-auto border-r border-outline-variant bg-white p-4 lg:flex">
        <div className="flex items-center gap-2 p-1">
          <AvatarBadge
            src={weddingAvatarUrl}
            alt={weddingName}
            fallback={initials}
            href="/account"
            title="Change wedding photo"
          />
          <div className="min-w-0">
            <p className="truncate font-display text-headline-md text-primary">{weddingName}</p>
            <p className="text-body-sm text-on-surface-variant">{weddingDateLabel}</p>
          </div>
        </div>
        <nav
          aria-label="Wedding workspace"
          className="flex flex-1 flex-col justify-between gap-1 text-label-lg"
        >
          {navItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              className="flex items-center gap-2 rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-low aria-[current=page]:bg-secondary-container aria-[current=page]:text-primary"
            >
              {item.icon === 'live_tv' ? (
                <LiveStreamIcon />
              ) : (
                <span aria-hidden="true" className="symbol text-[21px]">
                  {item.icon}
                </span>
              )}
              {item.label}
            </Link>
          ))}
          {showDayMode && <AdminDayModeLink />}
          <Link
            href="/#faqs"
            className="flex items-center gap-2 rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
          >
            <span aria-hidden="true" className="symbol text-[21px]">
              help
            </span>
            Help &amp; Support
          </Link>
        </nav>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant bg-white px-4 py-4 shadow-sm sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/onboarding"
              className="inline-flex min-h-10 items-center rounded-xl border border-outline-variant px-2.5 text-label-md text-primary hover:bg-surface-container-low lg:hidden"
            >
              ← Overview
            </Link>
            <h1 className="text-headline-sm font-bold tracking-tight">Expenses</h1>
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {!localOnly && (
              <button
                type="button"
                onClick={() => setDrawer({ open: true, mode: 'create' })}
                className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary"
              >
                + <span className="max-[420px]:sr-only">Add payment</span>
              </button>
            )}
            <AvatarBadge
              src={userAvatarUrl}
              alt="My account"
              fallback={fullName.slice(0, 1).toUpperCase()}
              size="sm"
              href="/account"
              title="My account"
            />
            <LogoutButton compact />
          </div>
        </header>

        <main className="mx-auto flex max-w-[1088px] flex-col gap-6 p-5 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-headline-lg text-primary">Expenses</h2>
              <p className="mt-1 text-body-md text-on-surface-variant">
                Record actual completed payments. No budget or settlements required.
              </p>
            </div>
            {!localOnly && (
              <button
                type="button"
                disabled={items.length === 0}
                onClick={handleExportCsv}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-outline-variant bg-white px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-50"
              >
                <span aria-hidden="true" className="symbol text-[18px]">
                  download
                </span>
                Export CSV
              </button>
            )}
          </div>

          {localOnly ? (
            <div
              role="note"
              className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-4 text-body-sm text-on-tertiary-fixed"
            >
              You are signed in with a local auto-login draft account. Expense tracking requires a
              verified account with a saved wedding workspace.
            </div>
          ) : (
            <>
              <section
                aria-label="Total paid summary"
                className="rounded-2xl bg-primary-container p-6 text-white shadow-sm sm:p-8"
              >
                <p className="text-label-sm tracking-widest text-primary-fixed-dim uppercase">
                  Total paid
                </p>
                <p className="mt-1 font-display text-display-lg leading-none tabular-nums max-sm:text-display-lg-mobile">
                  {formatPaiseInr(totalPaise)}
                </p>
                <p className="mt-2 text-body-sm text-primary-fixed">
                  {paymentCount} recorded {paymentCount === 1 ? 'payment' : 'payments'}
                </p>
              </section>

              {feedback && (
                <p
                  role="status"
                  className="rounded-xl bg-secondary-container/50 px-4 py-3 text-body-sm text-primary"
                >
                  {feedback}
                </p>
              )}
              {pageError && (
                <p
                  role="alert"
                  className="rounded-xl bg-error-container/70 px-4 py-3 text-body-sm text-on-error-container"
                >
                  {pageError}
                </p>
              )}

              <section
                aria-label="Filter by payment method"
                className="flex flex-wrap gap-2 overflow-x-auto pb-1"
              >
                <button
                  type="button"
                  onClick={() => void selectMethod('')}
                  aria-pressed={methodFilter === ''}
                  className={`min-h-9 shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-label-md ${
                    methodFilter === ''
                      ? 'bg-primary-container text-white'
                      : 'border border-outline-variant bg-white text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  All
                </button>
                {paymentMethods.map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => void selectMethod(method)}
                    aria-pressed={methodFilter === method}
                    className={`min-h-9 shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-label-md ${
                      methodFilter === method
                        ? 'bg-primary-container text-white'
                        : 'border border-outline-variant bg-white text-on-surface-variant hover:bg-surface-container-low'
                    }`}
                  >
                    {paymentMethodLabels[method]}
                  </button>
                ))}
              </section>

              {items.length === 0 ? (
                <section className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-outline-variant bg-white p-10 text-center">
                  <span className="grid size-14 place-items-center rounded-full bg-surface-container-low text-primary">
                    <span aria-hidden="true" className="symbol text-[28px]">
                      payments
                    </span>
                  </span>
                  <h3 className="font-display text-headline-md text-primary">
                    {methodFilter ? 'No matching payments' : 'No payments recorded yet'}
                  </h3>
                  <p className="max-w-md text-body-md text-on-surface-variant">
                    {methodFilter
                      ? 'Try switching back to All to view every recorded payment.'
                      : 'Add deposits and completed payments to keep a clear shared total in INR.'}
                  </p>
                  {!methodFilter && (
                    <button
                      type="button"
                      onClick={() => setDrawer({ open: true, mode: 'create' })}
                      className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary"
                    >
                      + Add your first payment
                    </button>
                  )}
                </section>
              ) : (
                <>
                  <ul className="divide-y divide-outline-variant/60 overflow-hidden rounded-2xl border border-outline-variant bg-white shadow-ambient">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <p className="text-body-md font-semibold text-primary break-words">
                            {item.description}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-label-sm text-on-surface-variant">
                            <span>Paid by {item.payerName}</span>
                            <span className="rounded-full bg-secondary-container/60 px-2.5 py-0.5 text-primary">
                              {paymentMethodLabels[item.method]}
                            </span>
                            <span>{formatPaidDate(item.paidAt, initialData.timeZone)}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 sm:shrink-0 sm:justify-end">
                          <p className="font-display text-headline-md text-primary tabular-nums">
                            {formatPaiseInr(item.amountPaise)}
                          </p>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDrawer({ open: true, mode: 'edit', expense: item })}
                              className="min-h-9 cursor-pointer rounded-xl border border-outline-variant px-3 py-1.5 text-label-md text-primary hover:bg-surface-container-low"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError('');
                                setDeleting(item);
                              }}
                              className="min-h-9 cursor-pointer rounded-xl px-3 py-1.5 text-label-md text-error hover:bg-error-container/50"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {nextCursor && (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        disabled={loadingList}
                        onClick={() => void fetchExpenses({ cursor: nextCursor, append: true })}
                        className="min-h-10 cursor-pointer rounded-xl border border-outline-variant bg-white px-5 py-2 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-60"
                      >
                        {loadingList ? 'Loading…' : 'Load more payments'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>

      {!localOnly && (
        <ExpenseDrawer
          open={drawer.open}
          mode={drawer.mode}
          expense={drawer.expense}
          timeZone={initialData.timeZone}
          onClose={() => setDrawer((prev) => ({ ...prev, open: false }))}
          onSaved={handleSaved}
          onRefreshConflict={() => fetchExpenses()}
        />
      )}

      <ConfirmDeleteExpenseDialog
        expense={deleting}
        busy={deleteBusy}
        error={deleteError}
        onCancel={() => {
          setDeleting(null);
          setDeleteError('');
        }}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
