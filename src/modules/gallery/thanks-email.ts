import 'server-only';

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatExpiry(iso: string) {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'long' }).format(new Date(iso));
}

export type ThanksEmailInput = {
  to: string;
  householdName: string;
  weddingName: string;
  subject: string;
  message: string;
  galleryUrl: string;
  galleryEndAt: string | null;
  albumNames: string[];
  approvedPhotoCount: number;
};

/**
 * Render an individual thank-you & private gallery email (one recipient per message).
 * Always includes the gallery expiry date when known and escapes all user-supplied text.
 */
export function buildThanksEmail(input: ThanksEmailInput) {
  const safeSubject = input.subject.replace(/[\r\n]+/g, ' ').trim();
  const greeting = input.householdName ? `Dear ${input.householdName},` : 'Dear family & friends,';
  const expiryLine = input.galleryEndAt
    ? `Please browse and download your favourite photos before ${formatExpiry(input.galleryEndAt)}.`
    : 'Browse and download your favourite photos using the private link below.';
  const albumLine =
    input.albumNames.length > 0
      ? `Albums available (${input.approvedPhotoCount} approved ${input.approvedPhotoCount === 1 ? 'photo' : 'photos'}): ${input.albumNames.join(', ')}.`
      : 'Our approved wedding albums are ready to browse.';

  const text = [
    input.weddingName,
    greeting,
    input.message,
    albumLine,
    expiryLine,
    `Open wedding gallery: ${input.galleryUrl}`,
    'This link is private to wedding guests and shows only published photo albums.',
  ].join('\n\n');

  const html = `<div style="background:#faf9f5;padding:20px">
  <div style="max-width:520px;margin:auto;text-align:center;font:16px/1.55 Arial,sans-serif;color:#183f34;background:white;border:1px solid #ccd8d3;border-radius:16px;padding:28px">
    <small style="letter-spacing:2px;color:#5a6b65">THANK YOU &amp; WEDDING PHOTOS</small>
    <h1 style="font:normal 32px Georgia,serif;margin:12px 0 8px">${escapeHtml(input.weddingName)}</h1>
    <p style="margin:12px 0 8px"><strong>${escapeHtml(greeting)}</strong></p>
    <p style="white-space:pre-line;margin:0 0 18px">${escapeHtml(input.message)}</p>
    <div style="border-top:1px solid #ccd8d3;border-bottom:1px solid #ccd8d3;padding:14px 0;margin:16px 0;font-size:14px;color:#334c44">
      <p style="margin:0 0 6px">${escapeHtml(albumLine)}</p>
      <p style="margin:0;color:#7d5700"><strong>${escapeHtml(expiryLine)}</strong></p>
    </div>
    <a style="display:inline-block;background:#183f34;color:white;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:600;margin-top:8px" href="${escapeHtml(input.galleryUrl)}">Open wedding gallery</a>
    <p style="font-size:12px;color:#5a6b65;margin-top:18px">This private link shows only approved wedding albums. No account is required.</p>
  </div>
</div>`;

  return { to: [input.to], subject: safeSubject, text, html };
}
