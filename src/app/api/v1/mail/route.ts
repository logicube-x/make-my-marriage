import { NextResponse } from 'next/server';
import { listCampaigns } from '@/modules/mail/mail.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export const GET = teamRoute('/api/v1/mail', async ({ account, req }) => {
  const limitRaw = req.nextUrl.searchParams.get('limit');
  const limit = limitRaw ? Number(limitRaw) : 25;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    return NextResponse.json(
      { error: { code: 'INVALID_INPUT', message: 'Limit must be between 1 and 100.' } },
      { status: 400 },
    );
  }
  const result = await listCampaigns(account, limit);
  return result.ok ? NextResponse.json({ data: result.data }) : fromServiceFailure(result);
});
