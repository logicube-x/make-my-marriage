import { NextResponse, type NextRequest } from 'next/server';
import { sendNext } from '@/modules/mail/mail.service';
import { teamRoute, fromServiceFailure } from '@/server/auth/team-route';

export function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return teamRoute('/api/v1/mail/[id]/next', async ({ account, body, req }) => {
    const { id } = await context.params;
    // teamRoute validates the exact origin before invoking this handler.
    const result = await sendNext(account, id, body, req.headers.get('origin')!);
    return result.ok ? NextResponse.json({ data: result.data }) : fromServiceFailure(result);
  })(request);
}
