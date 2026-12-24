import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { ExpensesView } from '@/modules/expenses/components/expenses-view';
import { listExpenses } from '@/modules/expenses/expense.service';
import { readSetup } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Expenses — Make My Marriage' };

export default async function ExpensesPage() {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const setup = await readSetup(account);
  if (!setup) redirect('/onboarding');

  const names = [setup.details.bride.trim(), setup.details.groom.trim()].filter(Boolean);
  const weddingName = names.join(' & ') || 'Your wedding';
  const initials = names.map((name) => name[0]).join('&') || '♡';
  const weddingDateLabel =
    setup.details.date && !setup.details.undecided
      ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' }).format(
          new Date(setup.details.date + 'T00:00:00Z'),
        )
      : 'Date not decided yet';

  const result = await listExpenses(account);
  const initialData = result.ok
    ? result.data
    : {
        items: [],
        nextCursor: null,
        totalPaise: 0,
        paymentCount: 0,
        timeZone: setup.details.timeZone,
      };

  return (
    <>
      <SessionSync />
      <ExpensesView
        fullName={account.user.fullName}
        weddingName={weddingName}
        weddingDateLabel={weddingDateLabel}
        initials={initials}
        initialData={initialData}
        localOnly={account.localOnly}
      />
    </>
  );
}
