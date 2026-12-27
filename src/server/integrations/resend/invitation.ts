import 'server-only';

export function senderConfig() {
  const from = process.env.RESEND_FROM?.trim();
  const key = process.env.RESEND_API_KEY?.trim();
  return from && key ? { from, key } : null;
}
export async function submitInvitation(
  config: { from: string; key: string },
  sendKey: string,
  message: { to: string[]; subject: string; text: string; html: string },
): Promise<{ status: 'Sent'; providerId: string } | { status: 'Failed' | 'Needs review' }> {
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: 'Bearer ' + config.key,
        'Content-Type': 'application/json',
        'Idempotency-Key': sendKey,
      },
      body: JSON.stringify({ from: config.from, ...message }),
    });
    if (response.ok) {
      const { id } = await response.json();
      if (typeof id === 'string' && id.trim()) return { status: 'Sent', providerId: id };
    }
    if (response.status >= 400 && response.status < 500 && ![408, 409].includes(response.status))
      return { status: 'Failed' };
  } catch {
    // A timeout or malformed response may follow an accepted request.
  }
  return { status: 'Needs review' };
}
