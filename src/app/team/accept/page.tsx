import type { Metadata } from 'next';
import { AcceptInviteView } from '@/modules/members/components/accept-invite-view';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Accept invitation — Make My Marriage' };

export default async function AcceptInvitePage() {
  const account = await currentAccount();
  return <AcceptInviteView signedIn={Boolean(account)} userEmail={account?.user.email ?? null} />;
}
