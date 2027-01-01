import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { ThankYouView } from '@/modules/gallery/components/thank-you-view';
import { getThanksOverview } from '@/modules/gallery/thanks.service';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Thank-You & Gallery Emails — Make My Marriage' };

export default async function GalleryThanksPage() {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const meta = await readWorkspaceMeta(account);
  if (!meta) redirect('/onboarding');
  if (account.localOnly || !account.membership) redirect('/gallery');

  const overview = await getThanksOverview(account);
  if (!overview.ok) redirect('/gallery');

  return (
    <>
      <SessionSync />
      <ThankYouView
        fullName={account.user.fullName}
        weddingName={meta.weddingName}
        weddingDateLabel={meta.weddingDateLabel}
        initials={meta.initials}
        weddingAvatarUrl={meta.weddingAvatarUrl}
        userAvatarUrl={account.user.avatarUrl}
        showDayMode={account.membership.role === 'ADMIN'}
        initialData={overview.data}
      />
    </>
  );
}
