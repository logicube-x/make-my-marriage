import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { WebsiteEditorView } from '@/modules/site/components/website-editor-view';
import { getSite, listApprovedHeroOptions } from '@/modules/site/site.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Wedding Website — Make My Marriage' };

export default async function WebsitePage() {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const [meta, result, heroOptions] = await Promise.all([
    readWorkspaceMeta(account),
    getSite(account),
    listApprovedHeroOptions(account),
  ]);
  if (!meta) redirect('/onboarding');

  const initialData = result.ok
    ? result.data
    : {
        rev: 0,
        slug: null,
        draft: null,
        published: null,
        publishedAt: null,
        hasUnpublishedChanges: false,
        defaultCouple: {
          ...(meta.details.bride.trim() && { brideName: meta.details.bride.trim() }),
          ...(meta.details.groom.trim() && { groomName: meta.details.groom.trim() }),
        },
        weddingDate: meta.details.date && !meta.details.undecided ? meta.details.date : null,
      };

  return (
    <>
      <SessionSync />
      <WebsiteEditorView
        fullName={account.user.fullName}
        weddingName={meta.weddingName}
        weddingDateLabel={meta.weddingDateLabel}
        initials={meta.initials}
        weddingAvatarUrl={meta.weddingAvatarUrl}
        userAvatarUrl={account.user.avatarUrl}
        initialData={initialData}
        heroOptions={heroOptions}
        localOnly={account.localOnly}
        showDayMode={account.membership?.role === 'ADMIN'}
      />
    </>
  );
}
