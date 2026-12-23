import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AuthShell } from '@/modules/auth/components/auth-shell';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { readSetup } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'My account — Make My Marriage' };

export default async function AccountPage() {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const hasSetup = account.membership || (account.localOnly && (await readSetup(account)));
  return (
    <AuthShell mode="account">
      <p className="mb-2 text-label-sm tracking-wider text-secondary uppercase">My account</p>
      <h1 className="break-words font-display text-headline-lg">
        Welcome, {account.user.fullName}
      </h1>
      <p
        role="status"
        className="my-6 flex items-center gap-3 rounded-xl bg-secondary-container/40 p-4 text-body-md text-primary-container"
      >
        <span aria-hidden="true" className="symbol text-[20px]">
          check_circle
        </span>
        <span className="min-w-0 break-words">
          You’re logged in as <strong>{account.user.email}</strong>.
        </span>
      </p>
      <div className="flex flex-wrap items-start gap-3">
        <Link
          href="/onboarding"
          className="inline-flex items-center gap-2 rounded-xl border border-primary-container px-5 py-2.5 text-label-lg text-primary-container hover:bg-primary-fixed/35"
        >
          {hasSetup ? 'Open dashboard' : 'Start planning'} <span aria-hidden="true">→</span>
        </Link>
        <LogoutButton />
      </div>
    </AuthShell>
  );
}
