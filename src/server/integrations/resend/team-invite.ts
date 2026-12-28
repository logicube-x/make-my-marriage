import 'server-only';
import type { TeamRole } from '@/modules/members/member.types';
import { senderConfig, submitInvitation } from '@/server/integrations/resend/invitation';

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export type TeamInviteEmailStatus = 'sent' | 'failed' | 'unconfigured' | 'skipped';

function isReservedTestEmail(email: string): boolean {
  const lower = email.toLowerCase();
  return lower.endsWith('.invalid') || lower.endsWith('@example.com');
}

function formatExpiry(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'long' }).format(date);
}

/**
 * Send a one-time team member invitation email via Resend.
 * Never throws and never logs the recipient address or raw invite URL.
 */
export async function sendTeamInviteEmail(params: {
  to: string;
  inviteId: string;
  inviterName: string;
  weddingName: string;
  role: TeamRole;
  inviteUrl: string;
  expiresAt: Date;
}): Promise<TeamInviteEmailStatus> {
  if (isReservedTestEmail(params.to)) return 'skipped';

  const config = senderConfig();
  if (!config) return 'unconfigured';

  const roleLabel = params.role === 'ORGANISER' ? 'Organiser' : 'Admin';
  const roleDesc =
    params.role === 'ORGANISER'
      ? 'As an Organiser, you can manage planning, invitations, expenses, photo gallery, and team membership.'
      : 'As an Admin, you can manage planning, photo gallery, and Wedding Day Mode.';
  const expiryLabel = formatExpiry(params.expiresAt);
  const subject = `${params.inviterName} invited you to help plan ${params.weddingName}`.replace(
    /[\r\n]+/g,
    ' ',
  );

  const text = [
    params.weddingName,
    `${params.inviterName} invited you to join the planning team as ${roleLabel}.`,
    roleDesc,
    `Accept your invitation before ${expiryLabel}:`,
    params.inviteUrl,
    `Sign in with ${params.to} to accept. This one-time link expires in 7 days.`,
  ].join('\n\n');

  const html = `<div style="background:#faf9f5;padding:20px">
  <div style="max-width:520px;margin:auto;text-align:center;font:16px/1.55 Arial,sans-serif;color:#183f34;background:white;border:1px solid #ccd8d3;border-radius:16px;padding:28px">
    <small style="letter-spacing:2px;color:#5a6b65">TEAM INVITATION</small>
    <h1 style="font:normal 30px Georgia,serif;margin:12px 0 8px">${escapeHtml(params.weddingName)}</h1>
    <p style="margin:10px 0"><strong>${escapeHtml(params.inviterName)}</strong> invited you to join as <strong>${escapeHtml(roleLabel)}</strong>.</p>
    <p style="font-size:14px;color:#334c44;margin:0 0 18px">${escapeHtml(roleDesc)}</p>
    <a style="display:inline-block;background:#183f34;color:white;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:600" href="${escapeHtml(params.inviteUrl)}">Accept team invitation</a>
    <p style="font-size:13px;color:#7d5700;margin-top:18px">This one-time link expires on ${escapeHtml(expiryLabel)}.</p>
    <p style="font-size:12px;color:#5a6b65;margin-top:8px">Sign in with ${escapeHtml(params.to)} to accept this invitation. If you weren't expecting this, you can safely ignore this email.</p>
  </div>
</div>`;

  const result = await submitInvitation(config, `team-invite:${params.inviteId}`, {
    to: [params.to],
    subject,
    text,
    html,
  });

  return result.status === 'Sent' ? 'sent' : 'failed';
}
