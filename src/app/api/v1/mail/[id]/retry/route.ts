import { NextResponse, type NextRequest } from 'next/server';
import { retryFailedCampaign } from '@/modules/mail/mail.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return teamRoute('/api/v1/mail/[id]/retry', async ({ account, body }) => {
    const { id } = await context.params;
    const result = await retryFailedCampaign(account, id, body);
    return result.ok
      ? NextResponse.json({ data: result.data }, { status: 202 })
      : fromServiceFailure(result);
  })(request);
}
