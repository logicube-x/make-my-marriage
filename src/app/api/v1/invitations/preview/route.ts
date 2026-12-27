import { NextResponse } from 'next/server';
import { previewInvitations } from '@/modules/mail/preview.service';
import { teamRoute, fromServiceFailure } from '@/server/auth/team-route';
export const POST = teamRoute(
  '/api/v1/invitations/preview',
  async ({ account, body }) => {
    const result = await previewInvitations(account, body);
    if (!result.ok) return fromServiceFailure(result);
    return NextResponse.json({ data: result.data });
  },
  65536,
);
