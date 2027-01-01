import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { TeamView } from '@/modules/members/components/team-view';
import { listTeam } from '@/modules/members/member.service';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Team Members — Make My Marriage' };

export default async function TeamPage() {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const [meta, result] = await Promise.all([readWorkspaceMeta(account), listTeam(account)]);
  if (!meta) redirect('/onboarding');

  const initialData = result.ok
    ? result.data
    : {
        members: [],
        invites: [],
        canManageTeam: false,
        organiserCount: 0,
        currentRole: 'ADMIN' as const,
      };

  return (
    <>
      <SessionSync />
      <TeamView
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
