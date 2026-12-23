import 'server-only';
import { mkdir, writeFile } from 'node:fs/promises';

export function verificationDelivery() {
  if (process.env.RESEND_API_KEY && process.env.RESEND_FROM) return 'email';
  if (process.env.NODE_ENV === 'development' && process.env.AUTH_LOCAL_MAIL === '1') return 'local';
  throw new Error('Verification delivery is unavailable.');
}

export async function sendVerification(email: string, code: string, reference: string) {
  const text = `Your Make My Marriage verification code is ${code}. It expires in 15 minutes. Enter it in the browser where you signed up. If you did not request it, ignore this message.`;
  if (verificationDelivery() === 'local') {
    await mkdir('.auth-mail', { recursive: true, mode: 0o700 });
    await writeFile(`.auth-mail/${reference}.txt`, text, { mode: 0o600, flag: 'wx' });
    return;
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': reference,
    },
    body: JSON.stringify({
      from: process.env.RESEND_FROM,
      to: [email],
      subject: 'Verify your Make My Marriage email',
      text,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Verification delivery failed.');
}
