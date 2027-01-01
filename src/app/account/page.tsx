import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AuthShell } from '@/modules/auth/components/auth-shell';
import { AvatarUploader } from '@/modules/auth/components/avatar-uploader';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { readSetup, readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'My account — Make My Marriage' };

export default async function AccountPage() {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const [hasSetup, meta] = await Promise.all([
    account.membership || (account.localOnly && readSetup(account)),
    account.membership && !account.localOnly ? readWorkspaceMeta(account) : Promise.resolve(null),
  ]);
  const userInitial = account.user.fullName.slice(0, 1).toUpperCase() || 'A';

  return (
    <AuthShell mode="account">
      <p className="mb-2 text-label-sm tracking-wider text-secondary uppercase">My account</p>
      <h1 className="break-words font-display text-headline-lg">
        Welcome, {account.user.fullName}
      </h1>
      <p
        role="status"
        className="my-5 flex items-center gap-3 rounded-xl bg-secondary-container/40 p-4 text-body-md text-primary-container"
      >
        <span aria-hidden="true" className="symbol text-[20px]">
          check_circle
        </span>
        <span className="min-w-0 break-words">
          You’re logged in as <strong>{account.user.email}</strong>.
        </span>
      </p>

      <div className="mb-6 space-y-3">
        {meta && (
          <AvatarUploader
            scope="wedding"
            title="Wedding photo"
            description="Shown beside your wedding name in the sidebar."
            fallback={meta.initials}
            initialUrl={meta.weddingAvatarUrl}
          />
        )}
        <AvatarUploader
          scope="user"
          title="Your profile photo"
          description="Shown in the top-right account button. JPG, PNG, or WebP up to 4 MB."
          fallback={userInitial}
          initialUrl={account.user.avatarUrl ?? null}
        />
      </div>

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
