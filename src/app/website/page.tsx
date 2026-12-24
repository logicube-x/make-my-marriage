import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { readSetup } from '@/modules/onboarding/onboarding.service';
import { WebsiteEditorView } from '@/modules/site/components/website-editor-view';
import { getSite } from '@/modules/site/site.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Wedding Website — Make My Marriage' };

export default async function WebsitePage() {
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

  const result = await getSite(account);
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
          ...(setup.details.bride.trim() && { brideName: setup.details.bride.trim() }),
          ...(setup.details.groom.trim() && { groomName: setup.details.groom.trim() }),
        },
        weddingDate: setup.details.date && !setup.details.undecided ? setup.details.date : null,
      };

  return (
    <>
      <SessionSync />
      <WebsiteEditorView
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
