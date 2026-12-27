import { NextResponse, type NextRequest } from 'next/server';
import { getCampaignRecipients } from '@/modules/mail/mail.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return teamRoute('/api/v1/mail/[id]/recipients', async ({ account, req }) => {
    const { id } = await context.params;
    const result = await getCampaignRecipients(account, id, req.nextUrl.searchParams);
    return result.ok ? NextResponse.json({ data: result.data }) : fromServiceFailure(result);
  })(request);
}
