import 'server-only';
import { readWedding } from '@/modules/onboarding/onboarding.repository';
import {
  insertStreamGrant,
  listStreamGrantsMeta,
  publishSiteSnapshotAtomic,
  revokeStreamGrantInTransaction,
  saveSiteDraftAtomic,
  updateStreamSettings,
} from '@/modules/site/site.repository';
import {
  sitePublishSchema,
  sitePutSchema,
  streamLinkCreateSchema,
  streamPutSchema,
  validLinkId,
} from '@/modules/site/site.schema';
import type {
  GuestSiteData,
  GuestStreamData,
  SiteAdminData,
  SiteServiceResult,
  SiteSnapshot,
  StreamAdminData,
  StreamLinkMeta,
} from '@/modules/site/site.types';
import type { GuestContext } from '@/server/auth/guest-session';
import type { TeamAccount } from '@/server/auth/session';
import { connectMongoDB } from '@/server/mongodb';
import { digest, token } from '@/server/security/credentials';

function mapSnapshot(
  raw:
    | {
        templateKey?: 'classic' | 'minimal' | 'royal' | null;
        theme?: 'forest' | 'marigold' | 'ivory' | null;
        couple?: { brideName?: string | null; groomName?: string | null } | null;
        intro?: string | null;
        thankYou?: string | null;
      }
    | null
    | undefined,
): SiteSnapshot | null {
  if (!raw?.templateKey || !raw?.theme) return null;
  return {
    templateKey: raw.templateKey,
    theme: raw.theme,
    couple: {
      ...(raw.couple?.brideName && { brideName: raw.couple.brideName }),
      ...(raw.couple?.groomName && { groomName: raw.couple.groomName }),
    },
    ...(raw.intro && { intro: raw.intro }),
    ...(raw.thankYou && { thankYou: raw.thankYou }),
  };
}

function snapshotsEqual(a: SiteSnapshot | null, b: SiteSnapshot | null): boolean {
  if (!a || !b) return a === b;
  return (
    a.templateKey === b.templateKey &&
    a.theme === b.theme &&
    (a.couple.brideName ?? '') === (b.couple.brideName ?? '') &&
    (a.couple.groomName ?? '') === (b.couple.groomName ?? '') &&
    (a.intro ?? '') === (b.intro ?? '') &&
    (a.thankYou ?? '') === (b.thankYou ?? '')
  );
}

function youtubeWatchUrl(youtubeId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`;
}

async function resolveWeddingScope(account: TeamAccount) {
  if (!account.membership) {
    return {
      ok: false as const,
      status: 403 as const,
      code: 'WEDDING_REQUIRED',
      message: 'Complete wedding setup with a verified account first.',
    };
  }
  const wedding = await readWedding(account.membership.weddingId);
  if (!wedding) {
    return {
      ok: false as const,
      status: 404 as const,
      code: 'NOT_FOUND',
      message: 'Wedding workspace is unavailable.',
    };
  }
  return { ok: true as const, weddingId: account.membership.weddingId, wedding };
}

function toAdminSiteData(
  wedding: NonNullable<Awaited<ReturnType<typeof readWedding>>>,
): SiteAdminData {
  const draft = mapSnapshot(wedding.site?.draft);
  const published = mapSnapshot(wedding.site?.published);
  return {
    rev: wedding.rev,
    slug: wedding.site?.slug ?? null,
    draft,
    published,
    publishedAt: wedding.site?.publishedAt ? wedding.site.publishedAt.toISOString() : null,
    hasUnpublishedChanges: Boolean(draft && !snapshotsEqual(draft, published)),
    defaultCouple: {
      ...(wedding.couple?.brideName && { brideName: wedding.couple.brideName }),
      ...(wedding.couple?.groomName && { groomName: wedding.couple.groomName }),
    },
    weddingDate: wedding.weddingDate ?? null,
  };
}

export async function getSite(account: TeamAccount): Promise<SiteServiceResult<SiteAdminData>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;
  return { ok: true, data: toAdminSiteData(scope.wedding) };
}

export async function saveSiteDraft(
  account: TeamAccount,
  body: Record<string, unknown>,
): Promise<SiteServiceResult<SiteAdminData>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = sitePutSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  if (scope.wedding.rev !== parsed.data.rev) {
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      currentRev: scope.wedding.rev,
      message: 'Website settings changed elsewhere. Refresh and try again.',
    };
  }

  const saved = await saveSiteDraftAtomic(
    scope.weddingId,
    parsed.data.rev,
    parsed.data.slug,
    parsed.data.draft,
  );
  if (!saved.ok) {
    if (saved.reason === 'SLUG_TAKEN') {
      return {
        ok: false,
        status: 409,
        code: 'SLUG_TAKEN',
        message: 'That website slug is already in use. Choose another slug.',
        fields: ['slug'],
      };
    }
    const latest = await readWedding(scope.weddingId);
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      ...(latest && { currentRev: latest.rev }),
      message: 'Website settings changed elsewhere. Refresh and try again.',
    };
  }

  const refreshed = await readWedding(scope.weddingId);
  if (!refreshed) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Wedding workspace unavailable.' };
  }
  return { ok: true, data: toAdminSiteData(refreshed) };
}

export async function publishSite(
  account: TeamAccount,
  body: Record<string, unknown>,
): Promise<SiteServiceResult<SiteAdminData>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = sitePublishSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  if (scope.wedding.rev !== parsed.rev) {
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      currentRev: scope.wedding.rev,
      message: 'Website settings changed elsewhere. Refresh and try again.',
    };
  }

  const draft = mapSnapshot(scope.wedding.site?.draft);
  if (!draft) {
    return {
      ok: false,
      status: 400,
      code: 'NO_DRAFT',
      message: 'Save a website draft before publishing.',
    };
  }

  const publishedAt = new Date();
  const saved = await publishSiteSnapshotAtomic(scope.weddingId, parsed.rev, draft, publishedAt);
  if (!saved.ok) {
    const latest = await readWedding(scope.weddingId);
    return {
      ok: false,
      status: 409,
      code: 'REV_CONFLICT',
      ...(latest && { currentRev: latest.rev }),
      message: 'Website settings changed elsewhere. Refresh and try again.',
    };
  }

  const refreshed = await readWedding(scope.weddingId);
  if (!refreshed) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Wedding workspace unavailable.' };
  }
  return { ok: true, data: toAdminSiteData(refreshed) };
}

export async function getGuestSite(guest: GuestContext): Promise<SiteServiceResult<GuestSiteData>> {
  if (guest.kind !== 'FAMILY') {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN',
      message: 'This link cannot view the wedding website.',
    };
  }
  const wedding = await readWedding(guest.weddingId);
  const published = mapSnapshot(wedding?.site?.published);
  const publishedAt = wedding?.site?.publishedAt;
  if (!wedding || !published || !publishedAt) {
    return {
      ok: false,
      status: 404,
      code: 'NOT_PUBLISHED',
      message: 'The wedding website has not been published yet.',
    };
  }
  return {
    ok: true,
    data: {
      slug: wedding.site?.slug ?? null,
      published,
      publishedAt: publishedAt.toISOString(),
    },
  };
}

export async function getStream(account: TeamAccount): Promise<SiteServiceResult<StreamAdminData>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;
  const links = await listStreamGrantsMeta(scope.weddingId);
  const youtubeId = scope.wedding.stream?.youtubeId ?? null;
  const enabled = Boolean(scope.wedding.stream?.enabled && youtubeId);
  return {
    ok: true,
    data: {
      youtubeId,
      enabled,
      watchUrl: youtubeId ? youtubeWatchUrl(youtubeId) : null,
      links,
    },
  };
}

export async function saveStream(
  account: TeamAccount,
  body: Record<string, unknown>,
): Promise<SiteServiceResult<StreamAdminData>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = streamPutSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const ok = await updateStreamSettings(
    scope.weddingId,
    parsed.data.youtubeId,
    parsed.data.enabled,
  );
  if (!ok) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Wedding workspace unavailable.' };
  }
  const links = await listStreamGrantsMeta(scope.weddingId);
  return {
    ok: true,
    data: {
      youtubeId: parsed.data.youtubeId,
      enabled: parsed.data.enabled,
      watchUrl: parsed.data.youtubeId ? youtubeWatchUrl(parsed.data.youtubeId) : null,
      links,
    },
  };
}

export async function getGuestStream(
  guest: GuestContext,
): Promise<SiteServiceResult<GuestStreamData>> {
  const wedding = await readWedding(guest.weddingId);
  if (!wedding) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Stream unavailable.' };
  }
  const couple = {
    ...(wedding.couple?.brideName && { brideName: wedding.couple.brideName }),
    ...(wedding.couple?.groomName && { groomName: wedding.couple.groomName }),
  };
  const youtubeId = wedding.stream?.youtubeId;
  const enabled = Boolean(wedding.stream?.enabled && youtubeId);
  if (!enabled || !youtubeId) {
    return {
      ok: true,
      data: {
        enabled: false,
        couple,
        ...(wedding.weddingDate && { weddingDate: wedding.weddingDate }),
      },
    };
  }
  return {
    ok: true,
    data: {
      enabled: true,
      youtubeId,
      watchUrl: youtubeWatchUrl(youtubeId),
      couple,
      ...(wedding.weddingDate && { weddingDate: wedding.weddingDate }),
    },
  };
}

export async function listStreamLinks(
  account: TeamAccount,
): Promise<SiteServiceResult<{ items: StreamLinkMeta[] }>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;
  const items = await listStreamGrantsMeta(scope.weddingId);
  return { ok: true, data: { items } };
}

export async function createStreamLink(
  account: TeamAccount,
  body: Record<string, unknown>,
  origin: string,
): Promise<SiteServiceResult<{ link: StreamLinkMeta; watchUrl: string }>> {
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const parsed = streamLinkCreateSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      fields: parsed.fields,
    };
  }

  const rawToken = token();
  const link = await insertStreamGrant(scope.weddingId, digest(rawToken), parsed.expiresAt);
  return {
    ok: true,
    data: {
      link,
      watchUrl: `${origin}/watch#token=${rawToken}`,
    },
  };
}

export async function revokeStreamLink(
  account: TeamAccount,
  grantId: string,
): Promise<SiteServiceResult<null>> {
  if (!validLinkId(grantId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid link identifier.' };
  }
  const scope = await resolveWeddingScope(account);
  if (!scope.ok) return scope;

  const db = await connectMongoDB();
  const revoked = await db.transaction(async (session) =>
    revokeStreamGrantInTransaction(scope.weddingId, grantId, session),
  );
  if (!revoked) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Active link not found.' };
  }
  return { ok: true, data: null };
}
