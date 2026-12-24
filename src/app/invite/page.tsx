import type { Metadata } from 'next';
import { GuestInviteView } from '@/modules/households/components/guest-invite-view';

export const metadata: Metadata = { title: 'Wedding Invitation — Make My Marriage' };

export default function GuestInvitePage() {
  return <GuestInviteView />;
}
