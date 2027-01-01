import { invitationHistory, listCampaigns } from '@/modules/mail/mail.service';
import { mailPurposes, type MailPurpose } from '@/modules/mail/preview.types';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { validHouseholdId } from '@/modules/households/household.schema';
import { GuestsView } from '@/modules/households/components/guests-view';
import { listHouseholds } from '@/modules/households/household.service';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Invitations — Make My Marriage' };

export default async function InvitationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const params = await searchParams;
  const rawPurpose = typeof params.purpose === 'string' ? params.purpose.toUpperCase() : '';
  const initialPurpose: MailPurpose | undefined = (mailPurposes as readonly string[]).includes(
    rawPurpose,
  )
    ? (rawPurpose as MailPurpose)
    : undefined;
  const rawEventId = typeof params.eventId === 'string' ? params.eventId : '';
  const initialEventId = validHouseholdId(rawEventId) ? rawEventId : undefined;
  const [meta, result] = await Promise.all([readWorkspaceMeta(account), listHouseholds(account)]);
  if (!meta) redirect('/onboarding');
  if (!result.ok && !account.localOnly) throw new Error('Could not load invitations');
  const [deliveries, campaignsResult] = await Promise.all([
    invitationHistory(account),
    listCampaigns(account),
  ]);
  return (
    <>
      <SessionSync />
      <GuestsView
        invitations
        deliveries={deliveries}
        initialCampaigns={campaignsResult.ok ? campaignsResult.data.items : []}
        {...(initialPurpose && { initialPurpose })}
        {...(initialEventId && { initialEventId })}
        fullName={account.user.fullName}
        weddingName={meta.weddingName}
        initials={meta.initials}
        weddingAvatarUrl={meta.weddingAvatarUrl}
        userAvatarUrl={account.user.avatarUrl}
        weddingDateLabel={meta.weddingDateLabel}
        initialData={
          result.ok
            ? result.data
            : {
                items: [],
                events: [],
                timeZone: meta.details.timeZone,
                counts: { total: 0, yes: 0, no: 0, pending: 0 },
              }
        }
        localOnly={account.localOnly}
        showDayMode={account.membership?.role === 'ADMIN'}
      />
    </>
  );
}
