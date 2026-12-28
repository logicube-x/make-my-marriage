import 'server-only';
import { Types } from 'mongoose';
import { AccessGrant } from '@/modules/access/access-grant.model';
import { Photo } from '@/modules/gallery/photo.model';
import type { PhotoMediaType, PhotoStatus } from '@/modules/gallery/photo.types';
import { connectMongoDB } from '@/server/mongodb';

export type StoredPhoto = {
  id: string;
  weddingId: string;
  eventId: string;
  uploadId: string;
  memberId?: string;
  grantId?: string;
  status: PhotoStatus;
  declaredMediaType: PhotoMediaType;
  stagingKey?: string;
  imageKey?: string;
  thumbKey?: string;
  bytes?: number;
  mediaType?: PhotoMediaType;
  width?: number;
  height?: number;
  createdAt: Date;
  submittedAt?: Date;
  reviewedAt?: Date;
  reviewerId?: string;
  purgeAt?: Date;
};

function mapPhoto(doc: {
  _id: { toString(): string };
  weddingId: { toString(): string };
  eventId: { toString(): string };
  uploadId: string;
  memberId?: { toString(): string } | null;
  grantId?: { toString(): string } | null;
  status: PhotoStatus;
  declaredMediaType: PhotoMediaType;
  stagingKey?: string | null;
  imageKey?: string | null;
  thumbKey?: string | null;
  bytes?: number | null;
  mediaType?: PhotoMediaType | null;
  width?: number | null;
  height?: number | null;
  createdAt: Date;
  submittedAt?: Date | null;
  reviewedAt?: Date | null;
  reviewerId?: { toString(): string } | null;
  purgeAt?: Date | null;
}): StoredPhoto {
  return {
    id: doc._id.toString(),
    weddingId: doc.weddingId.toString(),
    eventId: doc.eventId.toString(),
    uploadId: doc.uploadId,
    ...(doc.memberId && { memberId: doc.memberId.toString() }),
    ...(doc.grantId && { grantId: doc.grantId.toString() }),
    status: doc.status,
    declaredMediaType: doc.declaredMediaType,
    ...(doc.stagingKey && { stagingKey: doc.stagingKey }),
    ...(doc.imageKey && { imageKey: doc.imageKey }),
    ...(doc.thumbKey && { thumbKey: doc.thumbKey }),
    ...(doc.bytes != null && { bytes: doc.bytes }),
    ...(doc.mediaType && { mediaType: doc.mediaType }),
    ...(doc.width != null && { width: doc.width }),
    ...(doc.height != null && { height: doc.height }),
    createdAt: doc.createdAt,
    ...(doc.submittedAt && { submittedAt: doc.submittedAt }),
    ...(doc.reviewedAt && { reviewedAt: doc.reviewedAt }),
    ...(doc.reviewerId && { reviewerId: doc.reviewerId.toString() }),
    ...(doc.purgeAt && { purgeAt: doc.purgeAt }),
  };
}

export async function findPhotoByUploadId(
  weddingId: string,
  uploadId: string,
): Promise<StoredPhoto | null> {
  await connectMongoDB();
  const doc = await Photo.findOne({ weddingId, uploadId }).lean();
  return doc ? mapPhoto(doc) : null;
}

export async function findPhotoById(
  weddingId: string,
  photoId: string,
): Promise<StoredPhoto | null> {
  await connectMongoDB();
  const doc = await Photo.findOne({ _id: photoId, weddingId }).lean();
  return doc ? mapPhoto(doc) : null;
}

export async function insertStagedPhoto(params: {
  weddingId: string;
  eventId: string;
  uploadId: string;
  memberId?: string;
  grantId?: string;
  declaredMediaType: PhotoMediaType;
  stagingKey: string;
  purgeAt: Date;
}): Promise<{ photo: StoredPhoto; created: boolean }> {
  await connectMongoDB();
  try {
    const doc = await Photo.create({
      weddingId: new Types.ObjectId(params.weddingId),
      eventId: new Types.ObjectId(params.eventId),
      uploadId: params.uploadId,
      ...(params.memberId && { memberId: new Types.ObjectId(params.memberId) }),
      ...(params.grantId && { grantId: new Types.ObjectId(params.grantId) }),
      status: 'STAGED',
      declaredMediaType: params.declaredMediaType,
      stagingKey: params.stagingKey,
      purgeAt: params.purgeAt,
    });
    return { photo: mapPhoto(doc), created: true };
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 11000) {
      const existing = await findPhotoByUploadId(params.weddingId, params.uploadId);
      if (existing) return { photo: existing, created: false };
    }
    throw error;
  }
}

export async function transitionStagedPhoto(params: {
  weddingId: string;
  photoId: string;
  nextStatus: 'PENDING' | 'APPROVED';
  imageKey: string;
  thumbKey: string;
  bytes: number;
  mediaType: PhotoMediaType;
  width: number;
  height: number;
  submittedAt: Date;
  purgeAt?: Date;
  clearStagingKey: boolean;
}): Promise<StoredPhoto | null> {
  await connectMongoDB();
  const update: {
    $set: Record<string, unknown>;
    $unset?: Record<string, 1>;
  } = {
    $set: {
      status: params.nextStatus,
      imageKey: params.imageKey,
      thumbKey: params.thumbKey,
      bytes: params.bytes,
      mediaType: params.mediaType,
      width: params.width,
      height: params.height,
      submittedAt: params.submittedAt,
      ...(params.purgeAt && { purgeAt: params.purgeAt }),
    },
  };
  const unset: Record<string, 1> = {};
  if (params.clearStagingKey) unset.stagingKey = 1;
  if (!params.purgeAt) unset.purgeAt = 1;
  if (Object.keys(unset).length) update.$unset = unset;

  const doc = await Photo.findOneAndUpdate(
    { _id: params.photoId, weddingId: params.weddingId, status: 'STAGED' },
    update,
    { returnDocument: 'after' },
  ).lean();
  return doc ? mapPhoto(doc) : null;
}

export async function reviewPendingPhotoAtomic(params: {
  weddingId: string;
  photoId: string;
  nextStatus: 'APPROVED' | 'REJECTED';
  reviewerId: string;
  reviewedAt: Date;
  purgeAt?: Date;
}): Promise<StoredPhoto | null> {
  await connectMongoDB();
  const update: { $set: Record<string, unknown>; $unset?: Record<string, 1> } = {
    $set: {
      status: params.nextStatus,
      reviewerId: new Types.ObjectId(params.reviewerId),
      reviewedAt: params.reviewedAt,
      ...(params.purgeAt && { purgeAt: params.purgeAt }),
    },
  };
  if (!params.purgeAt) {
    update.$unset = { purgeAt: 1 };
  }

  const doc = await Photo.findOneAndUpdate(
    { _id: params.photoId, weddingId: params.weddingId, status: 'PENDING' },
    update,
    { returnDocument: 'after' },
  ).lean();
  return doc ? mapPhoto(doc) : null;
}

export async function markPhotoDeletingAtomic(
  weddingId: string,
  photoId: string,
  purgeAt: Date,
): Promise<StoredPhoto | null> {
  await connectMongoDB();
  const doc = await Photo.findOneAndUpdate(
    { _id: photoId, weddingId, status: { $in: ['STAGED', 'PENDING', 'APPROVED', 'REJECTED'] } },
    { $set: { status: 'DELETING', purgeAt } },
    { returnDocument: 'after' },
  ).lean();
  return doc ? mapPhoto(doc) : null;
}

export async function listApprovedAlbumPhotos(
  weddingId: string,
  eventId: string,
  limit: number,
  cursor: { createdAt: Date; id: string } | null,
): Promise<StoredPhoto[]> {
  await connectMongoDB();
  const query: Record<string, unknown> = {
    weddingId,
    eventId,
    status: 'APPROVED',
  };
  if (cursor) {
    query.$or = [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: new Types.ObjectId(cursor.id) } },
    ];
  }
  const docs = await Photo.find(query)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  return docs.map(mapPhoto);
}

export async function listPhotosByStatus(
  weddingId: string,
  status: 'PENDING' | 'APPROVED' | 'REJECTED',
  eventId: string | undefined,
  limit: number,
  cursor: { createdAt: Date; id: string } | null,
): Promise<StoredPhoto[]> {
  await connectMongoDB();
  const ascending = status === 'PENDING'; // Oldest pending submissions first.
  const query: Record<string, unknown> = {
    weddingId,
    status,
    ...(eventId && { eventId }),
  };
  if (cursor) {
    query.$or = [
      { createdAt: ascending ? { $gt: cursor.createdAt } : { $lt: cursor.createdAt } },
      {
        createdAt: cursor.createdAt,
        _id: ascending
          ? { $gt: new Types.ObjectId(cursor.id) }
          : { $lt: new Types.ObjectId(cursor.id) },
      },
    ];
  }
  const docs = await Photo.find(query)
    .sort({ createdAt: ascending ? 1 : -1, _id: ascending ? 1 : -1 })
    .limit(limit + 1)
    .lean();
  return docs.map(mapPhoto);
}

export async function aggregateAlbumStats(weddingId: string): Promise<
  Map<
    string,
    {
      approvedCount: number;
      pendingCount: number;
      coverPhotoId?: string;
    }
  >
> {
  await connectMongoDB();
  const wid = new Types.ObjectId(weddingId);
  const [counts, covers] = await Promise.all([
    Photo.aggregate<{
      _id: { eventId: Types.ObjectId; status: PhotoStatus };
      count: number;
    }>([
      { $match: { weddingId: wid, status: { $in: ['APPROVED', 'PENDING'] } } },
      { $group: { _id: { eventId: '$eventId', status: '$status' }, count: { $sum: 1 } } },
    ]),
    Photo.aggregate<{ _id: Types.ObjectId; coverPhotoId: Types.ObjectId }>([
      { $match: { weddingId: wid, status: 'APPROVED' } },
      { $sort: { createdAt: -1, _id: -1 } },
      { $group: { _id: '$eventId', coverPhotoId: { $first: '$_id' } } },
    ]),
  ]);

  const map = new Map<
    string,
    { approvedCount: number; pendingCount: number; coverPhotoId?: string }
  >();
  for (const row of counts) {
    const key = row._id.eventId.toString();
    const entry = map.get(key) ?? { approvedCount: 0, pendingCount: 0 };
    if (row._id.status === 'APPROVED') entry.approvedCount = row.count;
    else if (row._id.status === 'PENDING') entry.pendingCount = row.count;
    map.set(key, entry);
  }
  for (const row of covers) {
    const key = row._id.toString();
    const entry = map.get(key) ?? { approvedCount: 0, pendingCount: 0 };
    entry.coverPhotoId = row.coverPhotoId.toString();
    map.set(key, entry);
  }
  return map;
}

export async function listDuePurgePhotos(now: Date, limit = 50): Promise<StoredPhoto[]> {
  await connectMongoDB();
  const docs = await Photo.find({
    $or: [{ purgeAt: { $lte: now } }, { status: 'DELETING' }],
  })
    .sort({ purgeAt: 1, _id: 1 })
    .limit(limit)
    .lean();
  return docs.map(mapPhoto);
}

export async function deletePhotoRecord(weddingId: string, photoId: string): Promise<void> {
  await connectMongoDB();
  await Photo.deleteOne({ _id: photoId, weddingId });
}

export async function updatePhotoKeysAfterCleanup(
  weddingId: string,
  photoId: string,
  remaining: { stagingKey?: string; imageKey?: string; thumbKey?: string },
): Promise<void> {
  await connectMongoDB();
  const unset: Record<string, 1> = {};
  if (!remaining.stagingKey) unset.stagingKey = 1;
  if (!remaining.imageKey) unset.imageKey = 1;
  if (!remaining.thumbKey) unset.thumbKey = 1;
  if (Object.keys(unset).length) {
    await Photo.updateOne({ _id: photoId, weddingId }, { $unset: unset });
  }
}

export async function insertGalleryGrant(params: {
  weddingId: string;
  tokenDigest: string;
  eventId?: string;
  allowUpload: boolean;
  expiresAt: Date;
}) {
  await connectMongoDB();
  return AccessGrant.create({
    weddingId: new Types.ObjectId(params.weddingId),
    tokenDigest: params.tokenDigest,
    kind: 'GALLERY',
    ...(params.eventId && { eventId: new Types.ObjectId(params.eventId) }),
    allowUpload: params.allowUpload,
    expiresAt: params.expiresAt,
  });
}

export async function findActiveGalleryGrantById(weddingId: string, grantId: string) {
  await connectMongoDB();
  const now = new Date();
  return AccessGrant.findOne({
    _id: grantId,
    weddingId,
    kind: { $in: ['GALLERY', 'FAMILY'] },
    revokedAt: null,
    expiresAt: { $gt: now },
  }).lean();
}

export async function findActiveGalleryGrantByDigest(tokenDigest: string) {
  await connectMongoDB();
  const now = new Date();
  return AccessGrant.findOne({
    tokenDigest,
    kind: 'GALLERY',
    revokedAt: null,
    expiresAt: { $gt: now },
  }).lean();
}

export async function listGalleryGrantsMeta(weddingId: string) {
  await connectMongoDB();
  return AccessGrant.find({ weddingId, kind: 'GALLERY' })
    .select('eventId allowUpload expiresAt revokedAt')
    .sort({ createdAt: -1 })
    .lean();
}

export async function revokeGalleryGrantById(weddingId: string, grantId: string) {
  await connectMongoDB();
  return AccessGrant.findOneAndUpdate(
    { _id: grantId, weddingId, kind: 'GALLERY', revokedAt: null },
    { $set: { revokedAt: new Date() } },
    { returnDocument: 'after' },
  ).lean();
}
