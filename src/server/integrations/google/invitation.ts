import 'server-only';
import MailComposer from 'nodemailer/lib/mail-composer';
import type { submitInvitation } from '@/server/integrations/resend/invitation';

export function gmailConfig(email: string) {
  const clientId = process.env.GMAIL_CLIENT_ID?.trim();
  const secret = process.env.GMAIL_CLIENT_SECRET?.trim();
  const refresh = process.env.GMAIL_REFRESH_TOKEN?.trim();
  const from = process.env.GMAIL_SENDER?.trim();
  if (!from || from !== email || !clientId || !secret || !refresh) return null;
  return { from, clientId, secret, refresh };
}

type Config = NonNullable<ReturnType<typeof gmailConfig>>;
export async function gmailAccess(config: Config): Promise<string | null> {
  try {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.secret,
        refresh_token: config.refresh,
        grant_type: 'refresh_token',
      }),
    });
    if (!response.ok) return null;
    const token: unknown = (await response.json()).access_token;
    return typeof token === 'string' && token.trim() ? token : null;
  } catch {
    return null;
  }
}

export async function submitGmail(
  from: string,
  token: string,
  message: Parameters<typeof submitInvitation>[2],
): ReturnType<typeof submitInvitation> {
  const [to] = message.to;
  if (
    message.to.length !== 1 ||
    !to ||
    [from, to].some((address) => !/^[^\s@,;<>:]+@[-a-zA-Z0-9.]+$/.test(address))
  )
    return { status: 'Failed' };
  let raw: string;
  try {
    const mime = await new MailComposer({
      from: { name: 'Make My Marriage', address: from },
      to: { name: '', address: to },
      subject: message.subject.replace(/[\r\n]+/g, ' '),
      text: message.text,
      html: message.html,
      disableFileAccess: true,
      disableUrlAccess: true,
    })
      .compile()
      .build();
    raw = mime.toString('base64url');
  } catch {
    return { status: 'Failed' };
  }
  // Never automatically retry a messages.send request, even on a lost response.
  try {
    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw }),
    });
    if (response.ok) {
      const id: unknown = (await response.json()).id;
      if (typeof id === 'string' && id.trim()) return { status: 'Sent', providerId: id };
    }
    if ([400, 401, 403, 404, 413, 429].includes(response.status)) return { status: 'Failed' };
  } catch {
    /* The message might already be in Sent. */
  }
  return { status: 'Needs review' };
}
