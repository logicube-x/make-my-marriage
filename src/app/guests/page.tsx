import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { GuestsView } from '@/modules/households/components/guests-view';
import { listHouseholds } from '@/modules/households/household.service';
import { readSetup } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Guest Management — Make My Marriage' };

export default async function GuestsPage({
  searchParams,
}: {
  searchParams: Promise<{ eventId?: string }>;
}) {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const setup = await readSetup(account);
  if (!setup) redirect('/onboarding');
  const resolvedSearchParams = await searchParams;
  const rawEventId = resolvedSearchParams.eventId;
  const initialEventFilter =
    typeof rawEventId === 'string' && /^[a-f0-9]{24}$/.test(rawEventId) ? rawEventId : '';

  const names = [setup.details.bride.trim(), setup.details.groom.trim()].filter(Boolean);
  const weddingName = names.join(' & ') || 'Your wedding';
  const initials = names.map((name) => name[0]).join('&') || '♡';
  const weddingDateLabel =
    setup.details.date && !setup.details.undecided
      ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' }).format(
          new Date(setup.details.date + 'T00:00:00Z'),
        )
      : 'Date not decided yet';

  const result = await listHouseholds(account);
  const initialData = result.ok
    ? result.data
    : {
        items: [],
        events: [],
        timeZone: setup.details.timeZone,
        counts: { total: 0, yes: 0, no: 0, pending: 0 },
      };

  return (
    <>
      <SessionSync />
      <GuestsView
        fullName={account.user.fullName}
        weddingName={weddingName}
        weddingDateLabel={weddingDateLabel}
        initials={initials}
        initialData={initialData}
        initialEventFilter={initialEventFilter}
        localOnly={account.localOnly}
      />
    </>
  );
}
