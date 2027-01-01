import { redirect } from 'next/navigation';
import { currentAccount } from '@/server/auth/session';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { GuestSidebar } from '@/modules/households/components/guest-sidebar';
import { listHouseholds } from '@/modules/households/household.service';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { loadDesigner } from '@/modules/invitation-design/design.service';
import { Designer } from '@/modules/invitation-design/components/designer';

export const metadata = { title: 'Digital Invitation Designer — Make My Marriage' };

export default async function DesignerPage() {
  const account = await currentAccount();
  if (!account) redirect('/login');
  if (!account.membership) redirect('/onboarding');
  const [meta, designer, households] = await Promise.all([
    readWorkspaceMeta(account),
    loadDesigner(account),
    listHouseholds(account),
  ]);
  if (!meta || !designer.ok || !households.ok) throw new Error('Unable to open designer');
  const families = households.data.items
    .filter((f) => f.replies.length)
    .map((f) => ({ id: f.id, label: f.contactName, style: f.cardStyle }));
  return (
    <div className="flex min-h-dvh bg-surface text-on-surface">
      <SessionSync />
      <GuestSidebar
        invitations
        initials={meta.initials}
        weddingAvatarUrl={meta.weddingAvatarUrl}
        weddingName={meta.weddingName}
        weddingDateLabel={meta.weddingDateLabel}
        showDayMode={account.membership.role === 'ADMIN'}
      />
      <Designer
        initial={designer.data}
        couple={meta.weddingName}
        date={meta.weddingDateLabel}
        families={families}
      />
    </div>
  );
}
