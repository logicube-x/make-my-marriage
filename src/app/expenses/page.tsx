import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { ExpensesView } from '@/modules/expenses/components/expenses-view';
import { listExpenses } from '@/modules/expenses/expense.service';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Expenses — Make My Marriage' };

export default async function ExpensesPage() {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const [meta, result] = await Promise.all([readWorkspaceMeta(account), listExpenses(account)]);
  if (!meta) redirect('/onboarding');

  const initialData = result.ok
    ? result.data
    : {
        items: [],
        nextCursor: null,
        totalPaise: 0,
        paymentCount: 0,
        timeZone: meta.details.timeZone,
      };

  return (
    <>
      <SessionSync />
      <ExpensesView
        fullName={account.user.fullName}
        weddingName={meta.weddingName}
        weddingDateLabel={meta.weddingDateLabel}
        initials={meta.initials}
        weddingAvatarUrl={meta.weddingAvatarUrl}
        userAvatarUrl={account.user.avatarUrl}
        initialData={initialData}
        localOnly={account.localOnly}
        showDayMode={account.membership?.role === 'ADMIN'}
      />
    </>
  );
}
