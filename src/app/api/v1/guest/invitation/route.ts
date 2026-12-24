import { NextResponse } from 'next/server';
import { getGuestInvitation } from '@/modules/households/household.service';
import { guestError, guestRoute } from '@/server/auth/guest-route';

export const GET = guestRoute('/api/v1/guest/invitation', async ({ guest }) => {
  const result = await getGuestInvitation(guest);
  if (!result.ok) return guestError(result.status, result.code, result.message);
  return NextResponse.json({ data: result.data }, { status: 200 });
});
