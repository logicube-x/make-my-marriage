import { NextResponse } from 'next/server';
import { confirmInvitation } from '@/modules/mail/mail.service';
import { teamRoute, fromServiceFailure } from '@/server/auth/team-route';
export const POST = teamRoute('/api/v1/invitations/send', async ({ account, body }) => {
  const result = await confirmInvitation(account, body);
  return result.ok
    ? NextResponse.json({ data: result.data }, { status: 202 })
    : fromServiceFailure(result);
});
