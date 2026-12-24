import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { DayModeView } from '@/modules/day/components/day-mode-view';
import { getDaySchedule } from '@/modules/day/day.service';
import { readSetup } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Wedding Day Mode — Make My Marriage' };

export default async function DayModePage() {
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

  const result = await getDaySchedule(account);
  const restrictedReason = result.ok
    ? null
    : result.code === 'ADMIN_ONLY'
      ? 'ADMIN_ONLY'
      : 'WEDDING_REQUIRED';

  return (
    <>
      <SessionSync />
      <DayModeView
        fullName={account.user.fullName}
        weddingName={weddingName}
        weddingDateLabel={weddingDateLabel}
        initials={initials}
        restrictedReason={restrictedReason}
        initialData={result.ok ? result.data : null}
      />
    </>
  );
}
