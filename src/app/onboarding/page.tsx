import type { Metadata } from 'next';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { OnboardingFlow } from '@/modules/onboarding/components/onboarding-flow';
import { cookies } from 'next/headers';
import { saveOnboarding } from '@/app/onboarding/actions';
import { listUpcomingEvents } from '@/modules/events/event.service';
import { readSetup, readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { listTaskAlerts } from '@/modules/tasks/task.service';
import { currentAccount, csrfToken, sessionName } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Wedding setup — Make My Marriage' };

const requestTime = cache(() => Date.now());

export default async function OnboardingPage() {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const saved = await readSetup(account);
  if (account.membership && !saved)
    return (
      <main className="p-8" role="alert">
        This wedding is unavailable.
      </main>
    );
  const [upcoming, alerts, meta] =
    saved && account.membership
      ? await Promise.all([
          listUpcomingEvents(account, 4),
          listTaskAlerts(account),
          readWorkspaceMeta(account),
        ])
      : [null, null, null];
  const raw = (await cookies()).get(sessionName)?.value;
  if (!raw) redirect('/login');

  return (
    <div className="flex min-h-dvh flex-col bg-surface text-on-surface antialiased selection:bg-primary-fixed">
      <SessionSync />
      <OnboardingFlow
        key={account.user.id}
        fullName={account.user.fullName}
        weddingAvatarUrl={meta?.weddingAvatarUrl ?? null}
        userAvatarUrl={account.user.avatarUrl ?? null}
        initialTime={requestTime()}
        initial={saved}
        upcomingEvents={upcoming}
        alerts={alerts}
        teamRole={account.membership?.role ?? null}
        saveAction={saveOnboarding.bind(null, csrfToken(raw))}
      />
    </div>
  );
}
