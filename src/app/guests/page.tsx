import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { GuestsView } from '@/modules/households/components/guests-view';
import { listHouseholds } from '@/modules/households/household.service';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Guest Management — Make My Marriage' };

export default async function GuestsPage({
  searchParams,
}: {
  searchParams: Promise<{ eventId?: string }>;
}) {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const [meta, resolvedSearchParams, result] = await Promise.all([
    readWorkspaceMeta(account),
    searchParams,
    listHouseholds(account),
  ]);
  if (!meta) redirect('/onboarding');
  const rawEventId = resolvedSearchParams.eventId;
  const initialEventFilter =
    typeof rawEventId === 'string' && /^[a-f0-9]{24}$/.test(rawEventId) ? rawEventId : '';

  const initialData = result.ok
    ? result.data
    : {
        items: [],
        events: [],
        timeZone: meta.details.timeZone,
        counts: { total: 0, yes: 0, no: 0, pending: 0 },
      };

  return (
    <>
      <SessionSync />
      <GuestsView
        fullName={account.user.fullName}
        weddingName={meta.weddingName}
        weddingDateLabel={meta.weddingDateLabel}
        initials={meta.initials}
        weddingAvatarUrl={meta.weddingAvatarUrl}
        userAvatarUrl={account.user.avatarUrl}
        initialData={initialData}
        initialEventFilter={initialEventFilter}
        localOnly={account.localOnly}
        showDayMode={account.membership?.role === 'ADMIN'}
      />
    </>
  );
}
