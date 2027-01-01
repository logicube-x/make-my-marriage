import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { LiveStreamingView } from '@/modules/site/components/live-streaming-view';
import { getStream } from '@/modules/site/site.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Live Streaming — Make My Marriage' };

export default async function LiveStreamingPage() {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const [meta, result] = await Promise.all([readWorkspaceMeta(account), getStream(account)]);
  if (!meta) redirect('/onboarding');

  const initialData = result.ok
    ? result.data
    : { youtubeId: null, enabled: false, watchUrl: null, links: [] };

  return (
    <>
      <SessionSync />
      <LiveStreamingView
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
