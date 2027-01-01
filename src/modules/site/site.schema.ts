import {
  siteTemplates,
  siteThemes,
  type SiteSnapshot,
  type SiteTemplateKey,
  type SiteThemeKey,
} from '@/modules/site/site.types';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const objectIdPattern = /^[a-f0-9]{24}$/;
const youtubeIdPattern = /^[A-Za-z0-9_-]{11}$/;
const allowedYouTubeHosts = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
]);
const controlChars = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;

const sitePutKeys = new Set(['rev', 'slug', 'draft']);
const draftKeys = new Set(['templateKey', 'theme', 'couple', 'intro', 'thankYou', 'heroKey']);
const heroKeyPattern =
  /^(?:img|thumb)\/[a-f0-9]{24}\/[a-f0-9]{24}\/[a-f0-9-]{36}\.(?:jpg|png|webp)$/;
const coupleKeys = new Set(['brideName', 'groomName']);
const streamPutKeys = new Set(['url', 'youtubeId', 'enabled']);
const streamLinkCreateKeys = new Set(['kind', 'expiresAt', 'expiresInDays']);

export function validLinkId(value: unknown): value is string {
  return typeof value === 'string' && objectIdPattern.test(value);
}

export function normalizeSlug(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (trimmed.length < 3 || trimmed.length > 80 || !slugPattern.test(trimmed)) return null;
  return trimmed;
}

function cleanOptionalText(
  value: unknown,
  maxLength: number,
  { allowNewlines = false }: { allowNewlines?: boolean } = {},
): { ok: true; value?: string } | { ok: false } {
  if (value === undefined || value === null) return { ok: true };
  if (typeof value !== 'string') return { ok: false };
  const normalized = allowNewlines ? value.replace(/\r\n/g, '\n').trim() : value.trim();
  if (!normalized) return { ok: true };
  if (normalized.length > maxLength) return { ok: false };
  if (controlChars.test(normalized)) return { ok: false };
  if (!allowNewlines && /[\r\n]/.test(normalized)) return { ok: false };
  return { ok: true, value: normalized };
}

export function sitePutSchema(
  body: Record<string, unknown>,
):
  | { ok: true; data: { rev: number; slug: string; draft: SiteSnapshot } }
  | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => !sitePutKeys.has(key));
  if (unknown.length) {
    return {
      ok: false,
      message: 'Remove unsupported fields before saving.',
      fields: unknown,
    };
  }

  if (typeof body.rev !== 'number' || !Number.isSafeInteger(body.rev) || body.rev < 0) {
    return { ok: false, message: 'A valid revision number is required.', fields: ['rev'] };
  }

  const slug = normalizeSlug(body.slug);
  if (!slug) {
    return {
      ok: false,
      message: 'Use 3–80 lowercase letters, numbers, or single hyphens for the website slug.',
      fields: ['slug'],
    };
  }

  if (!body.draft || typeof body.draft !== 'object' || Array.isArray(body.draft)) {
    return { ok: false, message: 'Website draft details are required.', fields: ['draft'] };
  }
  const draftObj = body.draft as Record<string, unknown>;
  const unknownDraft = Object.keys(draftObj).filter((key) => !draftKeys.has(key));
  if (unknownDraft.length) {
    return {
      ok: false,
      message: 'Remove unsupported draft fields before saving.',
      fields: unknownDraft.map((k) => `draft.${k}`),
    };
  }

  if (
    typeof draftObj.templateKey !== 'string' ||
    !siteTemplates.includes(draftObj.templateKey as SiteTemplateKey)
  ) {
    return {
      ok: false,
      message: 'Choose Classic, Minimal, or Royal.',
      fields: ['draft.templateKey'],
    };
  }

  if (typeof draftObj.theme !== 'string' || !siteThemes.includes(draftObj.theme as SiteThemeKey)) {
    return {
      ok: false,
      message: 'Choose Forest, Marigold, or Ivory.',
      fields: ['draft.theme'],
    };
  }

  let brideName: string | undefined;
  let groomName: string | undefined;
  if (draftObj.couple !== undefined) {
    if (!draftObj.couple || typeof draftObj.couple !== 'object' || Array.isArray(draftObj.couple)) {
      return { ok: false, message: 'Couple details are invalid.', fields: ['draft.couple'] };
    }
    const coupleObj = draftObj.couple as Record<string, unknown>;
    const unknownCouple = Object.keys(coupleObj).filter((key) => !coupleKeys.has(key));
    if (unknownCouple.length) {
      return {
        ok: false,
        message: 'Remove unsupported couple fields.',
        fields: unknownCouple.map((k) => `draft.couple.${k}`),
      };
    }
    const bride = cleanOptionalText(coupleObj.brideName, 100);
    if (!bride.ok) {
      return {
        ok: false,
        message: 'Bride name must be 100 characters or fewer.',
        fields: ['draft.couple.brideName'],
      };
    }
    const groom = cleanOptionalText(coupleObj.groomName, 100);
    if (!groom.ok) {
      return {
        ok: false,
        message: 'Groom name must be 100 characters or fewer.',
        fields: ['draft.couple.groomName'],
      };
    }
    brideName = bride.value;
    groomName = groom.value;
  }

  const intro = cleanOptionalText(draftObj.intro, 1000, { allowNewlines: true });
  if (!intro.ok) {
    return {
      ok: false,
      message: 'Welcome intro must be 1,000 characters or fewer.',
      fields: ['draft.intro'],
    };
  }

  const thankYou = cleanOptionalText(draftObj.thankYou, 1000, { allowNewlines: true });
  if (!thankYou.ok) {
    return {
      ok: false,
      message: 'Thank-you message must be 1,000 characters or fewer.',
      fields: ['draft.thankYou'],
    };
  }

  let heroKey: string | undefined;
  if (draftObj.heroKey !== undefined && draftObj.heroKey !== null) {
    if (typeof draftObj.heroKey !== 'string') {
      return { ok: false, message: 'Hero photo selection is invalid.', fields: ['draft.heroKey'] };
    }
    const trimmedKey = draftObj.heroKey.trim();
    if (trimmedKey) {
      if (!heroKeyPattern.test(trimmedKey)) {
        return {
          ok: false,
          message: 'Hero photo selection is invalid.',
          fields: ['draft.heroKey'],
        };
      }
      heroKey = trimmedKey;
    }
  }

  return {
    ok: true,
    data: {
      rev: body.rev,
      slug,
      draft: {
        templateKey: draftObj.templateKey as SiteTemplateKey,
        theme: draftObj.theme as SiteThemeKey,
        couple: {
          ...(brideName && { brideName }),
          ...(groomName && { groomName }),
        },
        ...(intro.value && { intro: intro.value }),
        ...(thankYou.value && { thankYou: thankYou.value }),
        ...(heroKey && { heroKey }),
      },
    },
  };
}

export function sitePublishSchema(
  body: Record<string, unknown>,
): { ok: true; rev: number } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => key !== 'rev');
  if (unknown.length) {
    return { ok: false, message: 'Remove unsupported fields before publishing.', fields: unknown };
  }
  if (typeof body.rev !== 'number' || !Number.isSafeInteger(body.rev) || body.rev < 0) {
    return { ok: false, message: 'A valid revision number is required.', fields: ['rev'] };
  }
  return { ok: true, rev: body.rev };
}

/**
 * Extract an exact 11-character YouTube video ID from an HTTPS YouTube URL
 * (`youtube.com/watch?v=...`, `/live/...`, `/embed/...`, `youtu.be/...`) or a bare ID.
 */
export function parseYouTubeId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (youtubeIdPattern.test(trimmed)) return trimmed;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!allowedYouTubeHosts.has(host)) return null;

  let candidate: string | null = null;
  if (host === 'youtu.be') {
    const segments = parsed.pathname.split('/').filter(Boolean);
    candidate = segments.length === 1 ? (segments[0] ?? null) : null;
  } else if (parsed.pathname === '/watch') {
    candidate = parsed.searchParams.get('v');
  } else {
    const liveMatch = /^\/(?:live|embed)\/([A-Za-z0-9_-]{11})\/?$/.exec(parsed.pathname);
    candidate = liveMatch?.[1] ?? null;
  }

  return candidate && youtubeIdPattern.test(candidate) ? candidate : null;
}

export function streamPutSchema(
  body: Record<string, unknown>,
):
  | { ok: true; data: { youtubeId: string | null; enabled: boolean } }
  | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => !streamPutKeys.has(key));
  if (unknown.length) {
    return { ok: false, message: 'Remove unsupported fields before saving.', fields: unknown };
  }
  if (typeof body.enabled !== 'boolean') {
    return { ok: false, message: 'Specify whether Watch live is enabled.', fields: ['enabled'] };
  }

  const rawValue = 'url' in body ? body.url : 'youtubeId' in body ? body.youtubeId : null;
  let youtubeId: string | null = null;

  if (rawValue !== null && rawValue !== undefined && rawValue !== '') {
    if (typeof rawValue !== 'string') {
      return {
        ok: false,
        message: 'Enter a valid HTTPS YouTube Live link.',
        fields: ['url'],
      };
    }
    const extracted = parseYouTubeId(rawValue);
    if (!extracted) {
      return {
        ok: false,
        message:
          'Enter a valid HTTPS YouTube URL (e.g. https://www.youtube.com/live/...) or 11-character video ID.',
        fields: ['url'],
      };
    }
    youtubeId = extracted;
  }

  if (body.enabled && !youtubeId) {
    return {
      ok: false,
      message: 'Add a valid YouTube Live link before showing Watch live to guests.',
      fields: ['url'],
    };
  }

  return { ok: true, data: { youtubeId, enabled: body.enabled } };
}

export function streamLinkCreateSchema(
  body: Record<string, unknown>,
): { ok: true; expiresAt: Date } | { ok: false; message: string; fields: string[] } {
  const unknown = Object.keys(body).filter((key) => !streamLinkCreateKeys.has(key));
  if (unknown.length) {
    return { ok: false, message: 'Remove unsupported fields.', fields: unknown };
  }
  if ('kind' in body && body.kind !== 'STREAM') {
    return {
      ok: false,
      message: 'Only stream-only links are supported on this route right now.',
      fields: ['kind'],
    };
  }

  if ('expiresAt' in body && body.expiresAt !== undefined) {
    if (typeof body.expiresAt !== 'string') {
      return { ok: false, message: 'Choose a valid expiry date.', fields: ['expiresAt'] };
    }
    const parsed = new Date(body.expiresAt);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      return {
        ok: false,
        message: 'Expiry date must be in the future.',
        fields: ['expiresAt'],
      };
    }
    const maxFuture = Date.now() + 365 * 24 * 60 * 60 * 1000;
    if (parsed.getTime() > maxFuture) {
      return {
        ok: false,
        message: 'Expiry date cannot be more than 1 year ahead.',
        fields: ['expiresAt'],
      };
    }
    return { ok: true, expiresAt: parsed };
  }

  const daysRaw = body.expiresInDays ?? 30;
  if (
    typeof daysRaw !== 'number' ||
    !Number.isSafeInteger(daysRaw) ||
    daysRaw < 1 ||
    daysRaw > 365
  ) {
    return {
      ok: false,
      message: 'Link lifetime must be between 1 and 365 days.',
      fields: ['expiresInDays'],
    };
  }
  return { ok: true, expiresAt: new Date(Date.now() + daysRaw * 24 * 60 * 60 * 1000) };
}
