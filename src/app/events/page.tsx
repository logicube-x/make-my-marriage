import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { EventsView } from '@/modules/events/components/events-view';
import { listEvents } from '@/modules/events/event.service';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Events — Make My Marriage' };

export default async function EventsPage() {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const [meta, result] = await Promise.all([readWorkspaceMeta(account), listEvents(account)]);
  if (!meta) redirect('/onboarding');

  const initialData = result.ok
    ? result.data
    : {
        dated: [],
        undated: [],
        timeZone: meta.details.timeZone,
        counts: { total: 0, dated: 0, undated: 0 },
      };

  return (
    <>
      <SessionSync />
      <EventsView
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
