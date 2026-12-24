import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { readSetup } from '@/modules/onboarding/onboarding.service';
import { LiveStreamingView } from '@/modules/site/components/live-streaming-view';
import { getStream } from '@/modules/site/site.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Live Streaming — Make My Marriage' };

export default async function LiveStreamingPage() {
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

  const result = await getStream(account);
  const initialData = result.ok
    ? result.data
    : { youtubeId: null, enabled: false, watchUrl: null, links: [] };

  return (
    <>
      <SessionSync />
      <LiveStreamingView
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
