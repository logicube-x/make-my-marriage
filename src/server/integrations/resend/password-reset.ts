import 'server-only';
import { mkdir, writeFile } from 'node:fs/promises';

export function passwordResetDelivery() {
  if (process.env.RESEND_API_KEY && process.env.RESEND_FROM) return 'email' as const;
  if (process.env.NODE_ENV === 'development' && process.env.AUTH_LOCAL_MAIL === '1') {
    return 'local' as const;
  }
  throw new Error('Password reset delivery is unavailable.');
}

export function passwordResetOrigin(requestOrigin: string) {
  const configured = process.env.APP_ORIGIN?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (
    process.env.NODE_ENV === 'development' &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(requestOrigin)
  ) {
    return requestOrigin;
  }
  throw new Error('Password reset origin is unavailable.');
}

export async function sendPasswordReset(email: string, resetUrl: string, reference: string) {
  const text = [
    'We received a request to reset your Make My Marriage password.',
    '',
    `Reset your password: ${resetUrl}`,
    '',
    'This link expires in 15 minutes and can only be used once. If you did not request a reset, you can safely ignore this email.',
  ].join('\n');

  if (passwordResetDelivery() === 'local') {
    await mkdir('.auth-mail', { recursive: true, mode: 0o700 });
    await writeFile(`.auth-mail/reset-${reference}.txt`, text, { mode: 0o600, flag: 'wx' });
    return;
  }

  const escapedUrl = resetUrl
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  const html = [
    '<p>We received a request to reset your Make My Marriage password.</p>',
    `<p><a href="${escapedUrl}">Reset your password</a></p>`,
    '<p>This link expires in 15 minutes and can only be used once. If you did not request a reset, you can safely ignore this email.</p>',
  ].join('');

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
      subject: 'Reset your Make My Marriage password',
      text,
      html,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Password reset delivery failed.');
}
