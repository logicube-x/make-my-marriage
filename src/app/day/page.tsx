import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { DayModeView } from '@/modules/day/components/day-mode-view';
import { getDaySchedule } from '@/modules/day/day.service';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Wedding Day Mode — Make My Marriage' };

export default async function DayModePage() {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const [meta, result] = await Promise.all([readWorkspaceMeta(account), getDaySchedule(account)]);
  if (!meta) redirect('/onboarding');

  const restrictedReason = result.ok
    ? null
    : result.code === 'ADMIN_ONLY'
      ? 'ADMIN_ONLY'
      : 'WEDDING_REQUIRED';

  return (
    <>
      <SessionSync />
      <DayModeView
        fullName={account.user.fullName}
        weddingName={meta.weddingName}
        weddingDateLabel={meta.weddingDateLabel}
        initials={meta.initials}
        weddingAvatarUrl={meta.weddingAvatarUrl}
        userAvatarUrl={account.user.avatarUrl}
        restrictedReason={restrictedReason}
        initialData={result.ok ? result.data : null}
      />
    </>
  );
}
