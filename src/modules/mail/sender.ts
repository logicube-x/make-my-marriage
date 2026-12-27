import 'server-only';
import type { TeamAccount } from '@/server/auth/session';
import { gmailConfig } from '@/server/integrations/google/invitation';
import { senderConfig } from '@/server/integrations/resend/invitation';

export function invitationSender(account: TeamAccount) {
  if (account.localOnly || !account.membership) return null;
  const provider = process.env.INVITATION_PROVIDER || 'resend';
  if (provider === 'gmail') {
    const config = gmailConfig(account.user.email);
    return config ? ({ provider, config } as const) : null;
  }
  const config = senderConfig();
  return provider === 'resend' && config ? ({ provider, config } as const) : null;
}
