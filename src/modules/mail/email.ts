import 'server-only';
import { dateLabel, when } from '@/modules/mail/format';
import type { InvitationPreview, MailPurpose } from '@/modules/mail/preview.types';

const PURPOSE_LABELS: Record<MailPurpose, { eyebrow: string; heading: string; cta: string }> = {
  INVITATION: {
    eyebrow: 'WEDDING INVITATION',
    heading: 'Your invited celebrations',
    cta: 'View invitation & RSVP',
  },
  REMINDER: {
    eyebrow: 'RSVP REMINDER',
    heading: 'Awaiting your reply',
    cta: 'Submit your RSVP',
  },
  UPDATE: {
    eyebrow: 'SCHEDULE UPDATE',
    heading: 'Updated celebrations',
    cta: 'View updated details',
  },
  THANKS: {
    eyebrow: 'THANK YOU & PHOTOS',
    heading: 'Wedding photo albums',
    cta: 'Open wedding gallery',
  },
};

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function invitationEmail(data: InvitationPreview, url: string) {
  const [family] = data.recipients;
  if (!family || data.recipients.length !== 1) throw new Error('Expected one family');
  const labels = PURPOSE_LABELS[data.purpose ?? 'INVITATION'];
  const date = dateLabel(data.weddingDate);
  const zone = family.functions.some((event) => event.localTime) ? 'Times in ' + data.timeZone : '';
  const events = family.functions.map((event) => [event.name, when(event)] as const);
  const text = [
    data.weddingName,
    date,
    family.greeting,
    data.message,
    labels.heading,
    ...events.map((parts) => parts.join(' — ')),
    zone,
    labels.cta,
    url,
  ]
    .filter(Boolean)
    .join('\n\n');
  const html = `<div style="background:#faf9f5;padding:20px">
  <div style="max-width:520px;margin:auto;text-align:center;font:16px/1.55 Arial,sans-serif;color:#183f34;background:white;border:1px solid #ccd8d3;border-radius:16px;padding:28px">
  <small style="letter-spacing:2px">${escapeHtml(labels.eyebrow)}</small>
  <h1 style="font:normal 34px Georgia,serif">${escapeHtml(data.weddingName)}</h1>
  <p>${escapeHtml(date)}</p>
  ${family.greeting ? '<strong>' + escapeHtml(family.greeting) + '</strong>' : ''}
  <p>${escapeHtml(data.message)}</p>
  <h2 style="border-top:1px solid #ccd8d3;padding-top:20px;font-size:17px">${escapeHtml(labels.heading)}</h2>
  ${events.map(([name, details]) => `<p><strong>${escapeHtml(name)}</strong><br>${escapeHtml(details)}</p>`).join('')}
  <p>${escapeHtml(zone)}</p>
  <a style="display:inline-block;background:#183f34;color:white;padding:12px 20px;border-radius:10px;text-decoration:none" href="${escapeHtml(url)}">${escapeHtml(labels.cta)}</a>
  <p style="font-size:13px">Keep this link private. Anyone with it can reply for your family.</p></div></div>`;
  return { to: [family.email], subject: data.subject.replace(/[\r\n]+/g, ' '), text, html };
}
