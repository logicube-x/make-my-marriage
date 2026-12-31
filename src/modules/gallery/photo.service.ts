import 'server-only';
import { randomUUID } from 'node:crypto';
import { findActiveEventById, findActiveEvents } from '@/modules/events/event.repository';
import { createThumbnailBuffer, validateAndSanitizeImage } from '@/modules/gallery/image-processor';
import {
  aggregateAlbumStats,
  deletePhotoRecord,
  findActiveGalleryGrantByDigest,
  findActiveGalleryGrantById,
  findPhotoById,
  findPhotoByUploadId,
  insertGalleryGrant,
  insertStagedPhoto,
  listApprovedAlbumPhotos,
  listDuePurgePhotos,
  listGalleryGrantsMeta,
  listPhotosByStatus,
  markPhotoDeletingAtomic,
  reviewPendingPhotoAtomic,
  revokeGalleryGrantById,
  transitionStagedPhoto,
  updatePhotoKeysAfterCleanup,
  type StoredPhoto,
} from '@/modules/gallery/photo.repository';
import {
  decodePhotoCursor,
  encodePhotoCursor,
  galleryLinkCreateSchema,
  isPhotoViewMode,
  prepareUploadSchema,
  reviewPhotoSchema,
  validPhotoObjectId,
} from '@/modules/gallery/photo.schema';
import {
  GALLERY_EXPIRY_WARNING_DAYS,
  MAX_PHOTO_BYTES,
  READ_URL_TTL_SECONDS,
  REJECTED_PHOTO_TTL_MS,
  STAGED_UPLOAD_TTL_MS,
  UPLOAD_URL_TTL_SECONDS,
  type AlbumListData,
  type GalleryLinkMeta,
  type GalleryServiceResult,
  type PhotoItem,
  type PhotoMediaType,
  type PhotoPage,
  type PhotoSignedUrlResult,
  type PhotoViewMode,
  type PreparedUploadResult,
} from '@/modules/gallery/photo.types';
import { findMembersByWedding } from '@/modules/members/member.repository';
import { readWedding } from '@/modules/onboarding/onboarding.repository';
import type { TeamAccount } from '@/server/auth/session';
import {
  getPhotoStorage,
  photoStorageMode,
  type ObjectStorage,
} from '@/server/integrations/r2/storage';
import { digest, token } from '@/server/security/credentials';

export type PhotoActor =
  | { scope: 'TEAM'; account: TeamAccount }
  | {
      scope: 'GUEST';
      grant: {
        grantId: string;
        weddingId: string;
        kind: 'FAMILY' | 'GALLERY';
      };
    };

function extForMediaType(mediaType: PhotoMediaType): string {
  if (mediaType === 'image/png') return 'png';
  if (mediaType === 'image/webp') return 'webp';
  return 'jpg';
}

function toPhotoItem(photo: StoredPhoto, eventNames?: Map<string, string>): PhotoItem {
  const eventName = eventNames?.get(photo.eventId);
  return {
    id: photo.id,
    eventId: photo.eventId,
    ...(eventName && { eventName }),
    status: photo.status,
    ...(photo.mediaType && { mediaType: photo.mediaType }),
    ...(photo.bytes != null && { bytes: photo.bytes }),
    ...(photo.width != null && { width: photo.width }),
    ...(photo.height != null && { height: photo.height }),
    uploaderKind: photo.memberId ? 'TEAM' : 'GUEST',
    createdAt: photo.createdAt.toISOString(),
    ...(photo.submittedAt && { submittedAt: photo.submittedAt.toISOString() }),
    ...(photo.reviewedAt && { reviewedAt: photo.reviewedAt.toISOString() }),
  };
}

function expiryMeta(galleryEndAt: Date | undefined, nowMs: number) {
  if (!galleryEndAt) {
    return { galleryEndAt: null, isExpired: false, expiringSoon: false };
  }
  const diffMs = galleryEndAt.getTime() - nowMs;
  return {
    galleryEndAt: galleryEndAt.toISOString(),
    isExpired: diffMs <= 0,
    expiringSoon: diffMs > 0 && diffMs <= GALLERY_EXPIRY_WARNING_DAYS * 86_400_000,
  };
}

async function resolveActorScope(actor: PhotoActor): Promise<
  | {
      ok: true;
      weddingId: string;
      galleryEndAt?: Date;
      isExpired: boolean;
      expiringSoon: boolean;
      isTeam: boolean;
      memberId?: string;
      grantId?: string;
      scopedEventId?: string;
      allowUpload: boolean;
    }
  | Extract<GalleryServiceResult<never>, { ok: false }>
> {
  const nowMs = Date.now();
  if (actor.scope === 'TEAM') {
    const membership = actor.account.membership;
    if (!membership) {
      return {
        ok: false,
        status: 403,
        code: 'WEDDING_REQUIRED',
        message: 'Complete wedding setup with a verified account to manage photos.',
      };
    }
    const [wedding, members] = await Promise.all([
      readWedding(membership.weddingId),
      findMembersByWedding(membership.weddingId),
    ]);
    if (!wedding) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Wedding not found.' };
    }
    const self = members.find((row) => row.userId === actor.account.user.id);
    if (!self) {
      return {
        ok: false,
        status: 403,
        code: 'WEDDING_REQUIRED',
        message: 'Membership is no longer active.',
      };
    }
    const exp = expiryMeta(wedding.galleryEndAt ?? undefined, nowMs);
    return {
      ok: true,
      weddingId: membership.weddingId,
      ...(wedding.galleryEndAt && { galleryEndAt: wedding.galleryEndAt }),
      isExpired: exp.isExpired,
      expiringSoon: exp.expiringSoon,
      isTeam: true,
      memberId: self.id,
      allowUpload: !exp.isExpired,
    };
  }

  // Always recheck current grant status (revocation + expiry) on every protected operation.
  const grant = await findActiveGalleryGrantById(actor.grant.weddingId, actor.grant.grantId);
  if (!grant) {
    return {
      ok: false,
      status: 403,
      code: 'GRANT_INVALID',
      message: 'This gallery link is invalid, expired or has been revoked.',
    };
  }
  const wedding = await readWedding(grant.weddingId.toString());
  if (!wedding) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Gallery not found.' };
  }
  const exp = expiryMeta(wedding.galleryEndAt ?? undefined, nowMs);
  return {
    ok: true,
    weddingId: grant.weddingId.toString(),
    ...(wedding.galleryEndAt && { galleryEndAt: wedding.galleryEndAt }),
    isExpired: exp.isExpired,
    expiringSoon: exp.expiringSoon,
    isTeam: false,
    grantId: grant._id.toString(),
    ...(grant.eventId && { scopedEventId: grant.eventId.toString() }),
    allowUpload: grant.allowUpload === true && !exp.isExpired,
  };
}

export async function verifyGalleryLinkToken(rawToken: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(rawToken)) {
    return {
      ok: false as const,
      status: 401 as const,
      code: 'INVALID_LINK',
      message: 'This gallery link is invalid.',
    };
  }
  const grant = await findActiveGalleryGrantByDigest(digest(rawToken));
  if (!grant) {
    return {
      ok: false as const,
      status: 403 as const,
      code: 'GRANT_INVALID',
      message: 'This gallery link has expired or been revoked.',
    };
  }
  const wedding = await readWedding(grant.weddingId.toString());
  if (!wedding) {
    return { ok: false as const, status: 404 as const, code: 'NOT_FOUND', message: 'Not found.' };
  }
  if (wedding.galleryEndAt && wedding.galleryEndAt.getTime() <= Date.now()) {
    return {
      ok: false as const,
      status: 410 as const,
      code: 'GALLERY_EXPIRED',
      message: 'This wedding photo gallery has expired.',
    };
  }
  return {
    ok: true as const,
    data: {
      grantId: grant._id.toString(),
      weddingId: grant.weddingId.toString(),
      kind: 'GALLERY' as const,
      ...(grant.eventId && { eventId: grant.eventId.toString() }),
      allowUpload: grant.allowUpload === true,
      expiresAt: grant.expiresAt.toISOString(),
    },
  };
}

export async function listAlbums(actor: PhotoActor): Promise<GalleryServiceResult<AlbumListData>> {
  const scope = await resolveActorScope(actor);
  if (!scope.ok) return scope;
  if (!scope.isTeam && scope.isExpired) {
    return {
      ok: false,
      status: 410,
      code: 'GALLERY_EXPIRED',
      message: 'This wedding photo gallery has expired.',
    };
  }

  const [events, stats] = await Promise.all([
    findActiveEvents(scope.weddingId),
    aggregateAlbumStats(scope.weddingId),
  ]);

  const filteredEvents = scope.scopedEventId
    ? events.filter((event) => event.id === scope.scopedEventId)
    : events;

  const albums = filteredEvents.map((event) => {
    const stat = stats.get(event.id);
    return {
      id: event.id,
      name: event.name,
      ...(event.localDate && { localDate: event.localDate }),
      approvedCount: stat?.approvedCount ?? 0,
      ...(scope.isTeam && { pendingCount: stat?.pendingCount ?? 0 }),
      ...(stat?.coverPhotoId && { coverPhotoId: stat.coverPhotoId }),
    };
  });

  return {
    ok: true,
    data: {
      albums,
      galleryEndAt: scope.galleryEndAt ? scope.galleryEndAt.toISOString() : null,
      isExpired: scope.isExpired,
      expiringSoon: scope.expiringSoon,
      storageMode: photoStorageMode(),
    },
  };
}

export async function listAlbumPhotos(
  actor: PhotoActor,
  eventId: string,
  options: { limit?: number; cursor?: string | null } = {},
): Promise<GalleryServiceResult<PhotoPage>> {
  const scope = await resolveActorScope(actor);
  if (!scope.ok) return scope;
  if (scope.isExpired) {
    return {
      ok: false,
      status: 410,
      code: 'GALLERY_EXPIRED',
      message: 'This wedding photo gallery has expired.',
    };
  }
  if (!validPhotoObjectId(eventId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid album ID.' };
  }
  if (scope.scopedEventId && scope.scopedEventId !== eventId) {
    return {
      ok: false,
      status: 403,
      code: 'ALBUM_FORBIDDEN',
      message: 'This link does not grant access to that album.',
    };
  }

  const event = await findActiveEventById(scope.weddingId, eventId);
  if (!event) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Album not found.' };
  }

  const limit = Math.min(100, Math.max(1, options.limit ?? 24));
  const cursor = decodePhotoCursor(options.cursor ?? null);
  const rows = await listApprovedAlbumPhotos(scope.weddingId, eventId, limit, cursor);
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];

  return {
    ok: true,
    data: {
      items: page.map((photo) => toPhotoItem(photo)),
      nextCursor: hasMore && last ? encodePhotoCursor(last.createdAt, last.id) : null,
    },
  };
}

export async function preparePhotoUpload(
  actor: PhotoActor,
  body: Record<string, unknown>,
  storageOverride?: ObjectStorage,
): Promise<GalleryServiceResult<PreparedUploadResult>> {
  const scope = await resolveActorScope(actor);
  if (!scope.ok) return scope;
  if (scope.isExpired) {
    return {
      ok: false,
      status: 410,
      code: 'GALLERY_EXPIRED',
      message: 'This wedding photo gallery has expired and no longer accepts uploads.',
    };
  }
  if (!scope.isTeam && !scope.allowUpload) {
    return {
      ok: false,
      status: 403,
      code: 'UPLOAD_FORBIDDEN',
      message: 'This link does not allow uploading photos.',
    };
  }

  const parsed = prepareUploadSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      ...(parsed.fields && { fields: parsed.fields }),
    };
  }

  if (scope.scopedEventId && scope.scopedEventId !== parsed.data.eventId) {
    return {
      ok: false,
      status: 403,
      code: 'ALBUM_FORBIDDEN',
      message: 'This link only allows uploading to its assigned album.',
    };
  }

  const event = await findActiveEventById(scope.weddingId, parsed.data.eventId);
  if (!event) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Selected album not found.' };
  }

  const storage = storageOverride ?? getPhotoStorage();
  if (!storage) {
    return {
      ok: false,
      status: 503,
      code: 'STORAGE_UNAVAILABLE',
      message: 'Photo storage is not configured yet.',
    };
  }

  // Idempotent retry: reuse existing record if uploader, album and contentType match.
  const existing = await findPhotoByUploadId(scope.weddingId, parsed.data.uploadId);
  if (existing) {
    const sameUploader = scope.isTeam
      ? existing.memberId === scope.memberId
      : existing.grantId === scope.grantId;
    if (
      !sameUploader ||
      existing.eventId !== parsed.data.eventId ||
      existing.declaredMediaType !== parsed.data.contentType
    ) {
      return {
        ok: false,
        status: 409,
        code: 'UPLOAD_CONFLICT',
        message: 'This upload ID was already used for a different photo request.',
      };
    }
    const signed = existing.stagingKey
      ? await storage.createPresignedPut(
          existing.stagingKey,
          existing.declaredMediaType,
          MAX_PHOTO_BYTES,
          UPLOAD_URL_TTL_SECONDS,
        )
      : { url: '', expiresAt: new Date() };
    return {
      ok: true,
      data: {
        id: existing.id,
        eventId: existing.eventId,
        uploadId: existing.uploadId,
        status: existing.status,
        putUrl: signed.url,
        contentType: existing.declaredMediaType,
        expiresAt: signed.expiresAt.toISOString(),
        reused: true,
      },
    };
  }

  const stagingKey = `staging/${scope.weddingId}/${randomUUID()}`;
  const { photo, created } = await insertStagedPhoto({
    weddingId: scope.weddingId,
    eventId: parsed.data.eventId,
    uploadId: parsed.data.uploadId,
    ...(scope.isTeam && scope.memberId && { memberId: scope.memberId }),
    ...(!scope.isTeam && scope.grantId && { grantId: scope.grantId }),
    declaredMediaType: parsed.data.contentType,
    stagingKey,
    purgeAt: new Date(Date.now() + STAGED_UPLOAD_TTL_MS),
  });

  if (!created) {
    const sameUploader = scope.isTeam
      ? photo.memberId === scope.memberId
      : photo.grantId === scope.grantId;
    if (
      !sameUploader ||
      photo.eventId !== parsed.data.eventId ||
      photo.declaredMediaType !== parsed.data.contentType
    ) {
      return {
        ok: false,
        status: 409,
        code: 'UPLOAD_CONFLICT',
        message: 'This upload ID was already used for a different photo request.',
      };
    }
  }

  const keyForPut = photo.stagingKey ?? stagingKey;
  const signed = await storage.createPresignedPut(
    keyForPut,
    photo.declaredMediaType,
    MAX_PHOTO_BYTES,
    UPLOAD_URL_TTL_SECONDS,
  );
  return {
    ok: true,
    data: {
      id: photo.id,
      eventId: photo.eventId,
      uploadId: photo.uploadId,
      status: photo.status,
      putUrl: signed.url,
      contentType: photo.declaredMediaType,
      expiresAt: signed.expiresAt.toISOString(),
      reused: !created,
    },
  };
}

export async function completePhotoUpload(
  actor: PhotoActor,
  photoId: string,
  storageOverride?: ObjectStorage,
): Promise<GalleryServiceResult<PhotoItem>> {
  const scope = await resolveActorScope(actor);
  if (!scope.ok) return scope;
  if (scope.isExpired) {
    return {
      ok: false,
      status: 410,
      code: 'GALLERY_EXPIRED',
      message: 'This wedding photo gallery has expired.',
    };
  }
  if (!scope.isTeam && !scope.allowUpload) {
    return {
      ok: false,
      status: 403,
      code: 'UPLOAD_FORBIDDEN',
      message: 'This link does not allow uploading photos.',
    };
  }
  if (!validPhotoObjectId(photoId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid photo ID.' };
  }

  const photo = await findPhotoById(scope.weddingId, photoId);
  if (!photo) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Photo upload not found.' };
  }
  const sameUploader = scope.isTeam
    ? photo.memberId === scope.memberId
    : photo.grantId === scope.grantId;
  if (!sameUploader) {
    return { ok: false, status: 403, code: 'UPLOAD_FORBIDDEN', message: 'Not your upload.' };
  }
  if (scope.scopedEventId && photo.eventId !== scope.scopedEventId) {
    return { ok: false, status: 403, code: 'ALBUM_FORBIDDEN', message: 'Album out of scope.' };
  }

  // Idempotent replay of an already completed upload.
  if (photo.status === 'PENDING' || photo.status === 'APPROVED') {
    return { ok: true, data: toPhotoItem(photo) };
  }
  if (photo.status !== 'STAGED' || !photo.stagingKey) {
    return {
      ok: false,
      status: 409,
      code: 'UPLOAD_INVALID_STATE',
      message: 'This upload can no longer be completed.',
      currentStatus: photo.status,
    };
  }

  const storage = storageOverride ?? getPhotoStorage();
  if (!storage) {
    return {
      ok: false,
      status: 503,
      code: 'STORAGE_UNAVAILABLE',
      message: 'Photo storage is not configured yet.',
    };
  }

  let rawBytes: Buffer | null = null;
  try {
    rawBytes = await storage.getObjectBytes(photo.stagingKey, MAX_PHOTO_BYTES);
  } catch (error) {
    if (error instanceof Error && error.message === 'OBJECT_TOO_LARGE') {
      await storage.deleteObject(photo.stagingKey);
      await deletePhotoRecord(scope.weddingId, photo.id);
      return {
        ok: false,
        status: 413,
        code: 'FILE_TOO_LARGE',
        message: 'Photos must be 10 MB or smaller.',
      };
    }
    throw error;
  }

  if (!rawBytes) {
    return {
      ok: false,
      status: 400,
      code: 'UPLOAD_MISSING',
      message: 'No uploaded file was found yet. Please retry the upload.',
    };
  }

  const validated = validateAndSanitizeImage(rawBytes, photo.declaredMediaType);
  if (!validated.ok) {
    const deleted = await storage.deleteObject(photo.stagingKey);
    if (deleted) await deletePhotoRecord(scope.weddingId, photo.id);
    else await markPhotoDeletingAtomic(scope.weddingId, photo.id, new Date());
    return {
      ok: false,
      status:
        validated.code === 'FILE_TOO_LARGE'
          ? 413
          : validated.code === 'UNSUPPORTED_TYPE'
            ? 415
            : 400,
      code: validated.code,
      message: validated.message,
    };
  }

  const thumbResult = await createThumbnailBuffer(validated.data.cleanBuffer);
  if (!thumbResult.ok) {
    const deleted = await storage.deleteObject(photo.stagingKey);
    if (deleted) await deletePhotoRecord(scope.weddingId, photo.id);
    else await markPhotoDeletingAtomic(scope.weddingId, photo.id, new Date());
    return {
      ok: false,
      status: 400,
      code: thumbResult.code,
      message: thumbResult.message,
    };
  }

  // Write sanitized image and resized WebP thumbnail to fresh server-only keys.
  const ext = extForMediaType(validated.data.mediaType);
  const idPart = randomUUID();
  const imageKey = `img/${scope.weddingId}/${photo.eventId}/${idPart}.${ext}`;
  const thumbKey = `thumb/${scope.weddingId}/${photo.eventId}/${idPart}.${extForMediaType(thumbResult.data.thumbMediaType)}`;

  await Promise.all([
    storage.putObjectBytes(imageKey, validated.data.cleanBuffer, validated.data.mediaType),
    storage.putObjectBytes(thumbKey, thumbResult.data.thumbBuffer, thumbResult.data.thumbMediaType),
  ]);

  const stagingDeleted = await storage.deleteObject(photo.stagingKey);
  const nextStatus = scope.isTeam ? 'APPROVED' : 'PENDING';
  const purgeAt = scope.isTeam ? scope.galleryEndAt : undefined;

  const updated = await transitionStagedPhoto({
    weddingId: scope.weddingId,
    photoId: photo.id,
    nextStatus,
    imageKey,
    thumbKey,
    bytes: validated.data.bytes,
    mediaType: validated.data.mediaType,
    width: validated.data.width,
    height: validated.data.height,
    submittedAt: new Date(),
    ...(purgeAt && { purgeAt }),
    clearStagingKey: stagingDeleted,
  });

  if (!updated) {
    const latest = await findPhotoById(scope.weddingId, photo.id);
    if (latest && (latest.status === 'PENDING' || latest.status === 'APPROVED')) {
      return { ok: true, data: toPhotoItem(latest) };
    }
    return {
      ok: false,
      status: 409,
      code: 'UPLOAD_INVALID_STATE',
      message: 'This upload state changed during processing.',
    };
  }

  return { ok: true, data: toPhotoItem(updated) };
}

export async function listModerationPhotos(
  actor: PhotoActor,
  options: {
    status?: 'PENDING' | 'APPROVED' | 'REJECTED';
    eventId?: string;
    limit?: number;
    cursor?: string | null;
  } = {},
): Promise<GalleryServiceResult<PhotoPage>> {
  const scope = await resolveActorScope(actor);
  if (!scope.ok) return scope;
  if (!scope.isTeam) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN',
      message: 'Only Organisers and Admins can review photos.',
    };
  }
  if (options.eventId && !validPhotoObjectId(options.eventId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid event filter.' };
  }

  const status = options.status ?? 'PENDING';
  const limit = Math.min(100, Math.max(1, options.limit ?? 24));
  const cursor = decodePhotoCursor(options.cursor ?? null);

  const [rows, events] = await Promise.all([
    listPhotosByStatus(scope.weddingId, status, options.eventId, limit, cursor),
    findActiveEvents(scope.weddingId),
  ]);
  const eventNames = new Map(events.map((event) => [event.id, event.name]));
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];

  return {
    ok: true,
    data: {
      items: page.map((photo) => toPhotoItem(photo, eventNames)),
      nextCursor: hasMore && last ? encodePhotoCursor(last.createdAt, last.id) : null,
    },
  };
}

export async function reviewPhoto(
  actor: PhotoActor,
  photoId: string,
  body: Record<string, unknown>,
): Promise<GalleryServiceResult<PhotoItem>> {
  const scope = await resolveActorScope(actor);
  if (!scope.ok) return scope;
  if (!scope.isTeam || !scope.memberId) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN',
      message: 'Only Organisers and Admins can approve or reject photos.',
    };
  }
  if (!validPhotoObjectId(photoId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid photo ID.' };
  }
  const parsed = reviewPhotoSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      ...(parsed.fields && { fields: parsed.fields }),
    };
  }

  const reviewedAt = new Date();
  const nextStatus = parsed.data.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
  const purgeAt =
    nextStatus === 'APPROVED'
      ? scope.galleryEndAt
      : new Date(reviewedAt.getTime() + REJECTED_PHOTO_TTL_MS);

  const updated = await reviewPendingPhotoAtomic({
    weddingId: scope.weddingId,
    photoId,
    nextStatus,
    reviewerId: scope.memberId,
    reviewedAt,
    ...(purgeAt && { purgeAt }),
  });

  if (!updated) {
    const existing = await findPhotoById(scope.weddingId, photoId);
    if (!existing) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Photo not found.' };
    }
    return {
      ok: false,
      status: 409,
      code: 'ALREADY_REVIEWED',
      message: `This photo was already marked ${existing.status.toLowerCase()}.`,
      currentStatus: existing.status,
    };
  }

  return { ok: true, data: toPhotoItem(updated) };
}

// Invitation artwork must never include a moderation-only image, even in a team preview.
export async function approvedInvitationPhoto(actor: PhotoActor, photoId: string) {
  const scope = await resolveActorScope(actor);
  if (!scope.ok || scope.isExpired || !validPhotoObjectId(photoId)) return null;
  const photo = await findPhotoById(scope.weddingId, photoId);
  if (
    !photo?.thumbKey ||
    photo.status !== 'APPROVED' ||
    (scope.scopedEventId && scope.scopedEventId !== photo.eventId)
  )
    return null;
  // The editor and exported canvas can use this small private thumbnail without public CORS.
  const storage = getPhotoStorage();
  if (!storage) return null;
  const bytes = await storage.getObjectBytes(photo.thumbKey, MAX_PHOTO_BYTES);
  const type = photo.thumbKey.endsWith('.webp') ? 'image/webp' : photo.mediaType;
  return bytes && type ? 'data:' + type + ';base64,' + bytes.toString('base64') : null;
}

export async function getPhotoSignedUrl(
  actor: PhotoActor,
  photoId: string,
  view: unknown,
  storageOverride?: ObjectStorage,
): Promise<GalleryServiceResult<PhotoSignedUrlResult>> {
  const scope = await resolveActorScope(actor);
  if (!scope.ok) return scope;
  if (scope.isExpired) {
    return {
      ok: false,
      status: 410,
      code: 'GALLERY_EXPIRED',
      message: 'This wedding photo gallery has expired.',
    };
  }
  if (!validPhotoObjectId(photoId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid photo ID.' };
  }
  if (!isPhotoViewMode(view)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'View must be THUMBNAIL, DISPLAY or DOWNLOAD.',
    };
  }

  const photo = await findPhotoById(scope.weddingId, photoId);
  if (!photo || photo.status === 'DELETING' || photo.status === 'STAGED') {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Photo not found.' };
  }

  if (!scope.isTeam) {
    // Guests may ONLY access APPROVED photos inside their authorised album scope.
    if (photo.status !== 'APPROVED') {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Photo not found.' };
    }
    if (scope.scopedEventId && photo.eventId !== scope.scopedEventId) {
      return { ok: false, status: 403, code: 'ALBUM_FORBIDDEN', message: 'Album out of scope.' };
    }
  }

  const key = view === 'THUMBNAIL' ? photo.thumbKey : photo.imageKey;
  if (!key) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Photo file unavailable.' };
  }

  const storage = storageOverride ?? getPhotoStorage();
  if (!storage) {
    return {
      ok: false,
      status: 503,
      code: 'STORAGE_UNAVAILABLE',
      message: 'Photo storage is not configured yet.',
    };
  }

  const ext = extForMediaType(photo.mediaType ?? 'image/jpeg');
  const filename = `wedding-photo-${photo.id}.${ext}`;
  const signed = await storage.createPresignedGet(
    key,
    view as PhotoViewMode,
    filename,
    READ_URL_TTL_SECONDS,
  );

  return {
    ok: true,
    data: {
      id: photo.id,
      view: view as PhotoViewMode,
      url: signed.url,
      expiresAt: signed.expiresAt.toISOString(),
    },
  };
}

export async function removePhoto(
  actor: PhotoActor,
  photoId: string,
  storageOverride?: ObjectStorage,
): Promise<GalleryServiceResult<{ id: string; status: 'DELETING' | 'DELETED' }>> {
  const scope = await resolveActorScope(actor);
  if (!scope.ok) return scope;
  if (!scope.isTeam) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN',
      message: 'Only Organisers and Admins can remove photos.',
    };
  }
  if (!validPhotoObjectId(photoId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid photo ID.' };
  }

  const marked = await markPhotoDeletingAtomic(scope.weddingId, photoId, new Date());
  if (!marked) {
    const existing = await findPhotoById(scope.weddingId, photoId);
    if (!existing) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Photo not found.' };
    }
    return { ok: true, data: { id: existing.id, status: 'DELETING' } };
  }

  const storage = storageOverride ?? getPhotoStorage();
  if (!storage) {
    return { ok: true, data: { id: marked.id, status: 'DELETING' } };
  }

  const results = await Promise.all([
    marked.stagingKey ? storage.deleteObject(marked.stagingKey) : Promise.resolve(true),
    marked.imageKey ? storage.deleteObject(marked.imageKey) : Promise.resolve(true),
    marked.thumbKey ? storage.deleteObject(marked.thumbKey) : Promise.resolve(true),
  ]);

  if (results.every(Boolean)) {
    await deletePhotoRecord(scope.weddingId, marked.id);
    return { ok: true, data: { id: marked.id, status: 'DELETED' } };
  }

  await updatePhotoKeysAfterCleanup(scope.weddingId, marked.id, {
    ...(marked.stagingKey && !results[0] && { stagingKey: marked.stagingKey }),
    ...(marked.imageKey && !results[1] && { imageKey: marked.imageKey }),
    ...(marked.thumbKey && !results[2] && { thumbKey: marked.thumbKey }),
  });
  return { ok: true, data: { id: marked.id, status: 'DELETING' } };
}

export async function createGalleryLink(
  account: TeamAccount,
  body: Record<string, unknown>,
  origin: string,
): Promise<GalleryServiceResult<{ link: GalleryLinkMeta; url: string }>> {
  const scope = await resolveActorScope({ scope: 'TEAM', account });
  if (!scope.ok) return scope;
  if (scope.isExpired) {
    return {
      ok: false,
      status: 410,
      code: 'GALLERY_EXPIRED',
      message: 'This wedding photo gallery has expired.',
    };
  }

  const parsed = galleryLinkCreateSchema(body);
  if (!parsed.ok) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: parsed.message,
      ...(parsed.fields && { fields: parsed.fields }),
    };
  }
  if (parsed.data.eventId) {
    const event = await findActiveEventById(scope.weddingId, parsed.data.eventId);
    if (!event) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Album not found.' };
    }
  }

  const cappedExpiry = scope.galleryEndAt
    ? new Date(Math.min(parsed.data.expiresAt.getTime(), scope.galleryEndAt.getTime()))
    : parsed.data.expiresAt;
  const raw = token();
  const baseOrigin = (process.env.APP_ORIGIN?.trim() || origin).replace(/\/+$/, '');

  const grant = await insertGalleryGrant({
    weddingId: scope.weddingId,
    tokenDigest: digest(raw),
    ...(parsed.data.eventId && { eventId: parsed.data.eventId }),
    allowUpload: parsed.data.allowUpload,
    expiresAt: cappedExpiry,
  });

  return {
    ok: true,
    data: {
      link: {
        id: grant._id.toString(),
        ...(grant.eventId && { eventId: grant.eventId.toString() }),
        allowUpload: grant.allowUpload === true,
        expiresAt: grant.expiresAt.toISOString(),
        active: true,
      },
      url: `${baseOrigin}/gallery#token=${raw}`,
    },
  };
}

export async function listGalleryLinks(
  account: TeamAccount,
): Promise<GalleryServiceResult<{ items: GalleryLinkMeta[] }>> {
  const scope = await resolveActorScope({ scope: 'TEAM', account });
  if (!scope.ok) return scope;
  const nowMs = Date.now();
  const rows = await listGalleryGrantsMeta(scope.weddingId);
  return {
    ok: true,
    data: {
      items: rows.map((row) => ({
        id: row._id.toString(),
        ...(row.eventId && { eventId: row.eventId.toString() }),
        allowUpload: row.allowUpload === true,
        expiresAt: row.expiresAt.toISOString(),
        ...(row.revokedAt && { revokedAt: row.revokedAt.toISOString() }),
        active: !row.revokedAt && row.expiresAt.getTime() > nowMs && !scope.isExpired,
      })),
    },
  };
}

export async function revokeGalleryLink(
  account: TeamAccount,
  grantId: string,
): Promise<GalleryServiceResult<{ id: string; revoked: true }>> {
  const scope = await resolveActorScope({ scope: 'TEAM', account });
  if (!scope.ok) return scope;
  if (!validPhotoObjectId(grantId)) {
    return { ok: false, status: 400, code: 'INVALID_ID', message: 'Invalid link ID.' };
  }
  const updated = await revokeGalleryGrantById(scope.weddingId, grantId);
  if (!updated) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Active gallery link not found.' };
  }
  return { ok: true, data: { id: updated._id.toString(), revoked: true } };
}

/**
 * Bounded physical cleanup helper for scheduled jobs:
 * deletes expired storage objects FIRST and retains keys in Atlas if deletion fails.
 */
export async function cleanupExpiredPhotos(
  now: Date = new Date(),
  limit = 50,
  storageOverride?: ObjectStorage,
): Promise<{ checked: number; deleted: number; retained: number }> {
  const storage = storageOverride ?? getPhotoStorage();
  if (!storage) return { checked: 0, deleted: 0, retained: 0 };

  const due = await listDuePurgePhotos(now, limit);
  let deleted = 0;
  let retained = 0;

  for (const photo of due) {
    const [stagingOk, imageOk, thumbOk] = await Promise.all([
      photo.stagingKey ? storage.deleteObject(photo.stagingKey) : Promise.resolve(true),
      photo.imageKey ? storage.deleteObject(photo.imageKey) : Promise.resolve(true),
      photo.thumbKey ? storage.deleteObject(photo.thumbKey) : Promise.resolve(true),
    ]);
    if (stagingOk && imageOk && thumbOk) {
      await deletePhotoRecord(photo.weddingId, photo.id);
      deleted += 1;
    } else {
      await updatePhotoKeysAfterCleanup(photo.weddingId, photo.id, {
        ...(photo.stagingKey && !stagingOk && { stagingKey: photo.stagingKey }),
        ...(photo.imageKey && !imageOk && { imageKey: photo.imageKey }),
        ...(photo.thumbKey && !thumbOk && { thumbKey: photo.thumbKey }),
      });
      retained += 1;
    }
  }

  return { checked: due.length, deleted, retained };
}
