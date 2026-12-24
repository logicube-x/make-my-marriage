import 'server-only';
import type { ClientSession } from 'mongoose';
import { AccessGrant } from '@/modules/access/access-grant.model';
import { Wedding } from '@/modules/onboarding/onboarding.model';
import type { SiteSnapshot } from '@/modules/site/site.types';
import { revokeGuestSessionsForGrants } from '@/server/auth/guest-session';
import { connectMongoDB } from '@/server/mongodb';

export async function saveSiteDraftAtomic(
  weddingId: string,
  expectedRev: number,
  slug: string,
  draft: SiteSnapshot,
): Promise<
  { ok: true; rev: number } | { ok: false; reason: 'NOT_FOUND_OR_CONFLICT' | 'SLUG_TAKEN' }
> {
  await connectMongoDB();
  try {
    const updated = await Wedding.findOneAndUpdate(
      { _id: weddingId, state: { $in: ['DRAFT', 'ACTIVE'] }, rev: expectedRev },
      {
        $set: {
          'site.slug': slug,
          'site.draft': draft,
        },
        $inc: { rev: 1 },
      },
      { returnDocument: 'after', runValidators: true },
    )
      .select('rev')
      .lean();
    if (!updated) return { ok: false, reason: 'NOT_FOUND_OR_CONFLICT' };
    return { ok: true, rev: updated.rev };
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 11000) {
      return { ok: false, reason: 'SLUG_TAKEN' };
    }
    throw error;
  }
}

export async function publishSiteSnapshotAtomic(
  weddingId: string,
  expectedRev: number,
  published: SiteSnapshot,
  publishedAt: Date,
): Promise<{ ok: true; rev: number } | { ok: false }> {
  await connectMongoDB();
  const updated = await Wedding.findOneAndUpdate(
    { _id: weddingId, state: { $in: ['DRAFT', 'ACTIVE'] }, rev: expectedRev },
    {
      $set: {
        'site.published': published,
        'site.publishedAt': publishedAt,
      },
      $inc: { rev: 1 },
    },
    { returnDocument: 'after', runValidators: true },
  )
    .select('rev')
    .lean();
  if (!updated) return { ok: false };
  return { ok: true, rev: updated.rev };
}

export async function updateStreamSettings(
  weddingId: string,
  youtubeId: string | null,
  enabled: boolean,
): Promise<boolean> {
  await connectMongoDB();
  const updateDoc: Record<string, unknown> = {
    $set: {
      'stream.enabled': enabled,
      ...(youtubeId && { 'stream.youtubeId': youtubeId }),
    },
  };
  if (!youtubeId) {
    updateDoc.$unset = { 'stream.youtubeId': 1 };
  }
  const result = await Wedding.updateOne(
    { _id: weddingId, state: { $in: ['DRAFT', 'ACTIVE'] } },
    updateDoc,
    { runValidators: true },
  );
  return result.matchedCount === 1;
}

export async function listStreamGrantsMeta(weddingId: string) {
  await connectMongoDB();
  const docs = await AccessGrant.find({ weddingId, kind: 'STREAM' })
    .select('kind createdAt expiresAt revokedAt')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  const now = Date.now();
  return docs.map((doc) => ({
    id: doc._id.toString(),
    kind: 'STREAM' as const,
    createdAt: doc.createdAt.toISOString(),
    expiresAt: doc.expiresAt.toISOString(),
    revokedAt: doc.revokedAt ? doc.revokedAt.toISOString() : null,
    active: !doc.revokedAt && doc.expiresAt.getTime() > now,
  }));
}

export async function insertStreamGrant(weddingId: string, tokenDigest: string, expiresAt: Date) {
  await connectMongoDB();
  const created = await AccessGrant.create({
    weddingId,
    tokenDigest,
    kind: 'STREAM',
    allowUpload: false,
    expiresAt,
  });
  return {
    id: created._id.toString(),
    kind: 'STREAM' as const,
    createdAt: created.createdAt.toISOString(),
    expiresAt: created.expiresAt.toISOString(),
    revokedAt: null,
    active: true,
  };
}

export async function revokeStreamGrantInTransaction(
  weddingId: string,
  grantId: string,
  session: ClientSession,
): Promise<boolean> {
  const result = await AccessGrant.updateOne(
    { _id: grantId, weddingId, kind: 'STREAM', revokedAt: null },
    { $set: { revokedAt: new Date() } },
    { session },
  );
  if (result.matchedCount !== 1) return false;
  await revokeGuestSessionsForGrants([grantId], session);
  return true;
}
