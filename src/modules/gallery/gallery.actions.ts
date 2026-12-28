'use server';

import { revalidatePath } from 'next/cache';
import {
  completePhotoUpload,
  createGalleryLink,
  getPhotoSignedUrl,
  listAlbumPhotos,
  listAlbums,
  listGalleryLinks,
  listModerationPhotos,
  preparePhotoUpload,
  removePhoto,
  reviewPhoto,
  revokeGalleryLink,
  verifyGalleryLinkToken,
  type PhotoActor,
} from '@/modules/gallery/photo.service';
import { findPhotoById } from '@/modules/gallery/photo.repository';
import {
  attachPhotoPreviews,
  resolvePreviewDataUrl,
  type PhotoWithPreview,
} from '@/modules/gallery/gallery.previews';
import {
  type AlbumListData,
  type GalleryFailure,
  type GalleryLinkMeta,
  type GalleryServiceResult,
  type PhotoItem,
  type PhotoMediaType,
  type PhotoViewMode,
  type ReviewDecision,
} from '@/modules/gallery/photo.types';
import { readWedding } from '@/modules/onboarding/onboarding.repository';
import { currentAccount } from '@/server/auth/session';
import { getPhotoStorage, photoStorageMode } from '@/server/integrations/r2/storage';

export type { PhotoWithPreview };

async function requireTeamActor(): Promise<PhotoActor | GalleryFailure> {
  const account = await currentAccount();
  if (!account) {
    return { ok: false, status: 401, code: 'UNAUTHENTICATED', message: 'Sign in to continue.' };
  }
  if (!account.membership) {
    return {
      ok: false,
      status: 403,
      code: 'WEDDING_REQUIRED',
      message: 'Complete wedding setup with a verified account first.',
    };
  }
  return { scope: 'TEAM', account };
}

export async function loadTeamAlbumsAction(): Promise<GalleryServiceResult<AlbumListData>> {
  const actor = await requireTeamActor();
  if ('ok' in actor) return actor;
  return listAlbums(actor);
}

export async function loadAlbumPhotosWithPreviewsAction(
  eventId: string,
  cursor?: string | null,
  limit = 24,
): Promise<GalleryServiceResult<{ items: PhotoWithPreview[]; nextCursor: string | null }>> {
  const actor = await requireTeamActor();
  if ('ok' in actor) return actor;
  const res = await listAlbumPhotos(actor, eventId, { limit, cursor: cursor ?? null });
  if (!res.ok) return res;
  const items = await attachPhotoPreviews(actor, res.data.items);
  return { ok: true, data: { items, nextCursor: res.data.nextCursor } };
}

export async function loadModerationPhotosAction(
  status: 'PENDING' | 'APPROVED' | 'REJECTED',
  eventId?: string,
  cursor?: string | null,
): Promise<GalleryServiceResult<{ items: PhotoWithPreview[]; nextCursor: string | null }>> {
  const actor = await requireTeamActor();
  if ('ok' in actor) return actor;
  const res = await listModerationPhotos(actor, {
    status,
    ...(eventId && { eventId }),
    limit: 24,
    cursor: cursor ?? null,
  });
  if (!res.ok) return res;
  const items = await attachPhotoPreviews(actor, res.data.items);
  return { ok: true, data: { items, nextCursor: res.data.nextCursor } };
}

/**
 * Local/team upload action backed by photo.service.ts (REST /api/v1/photos/* endpoints
 * remain pending the original OpenAPI specification).
 */
export async function uploadTeamPhotoAction(
  formData: FormData,
): Promise<GalleryServiceResult<PhotoWithPreview>> {
  const actor = await requireTeamActor();
  if ('ok' in actor) return actor;
  const storage = getPhotoStorage();
  if (!storage) {
    return {
      ok: false,
      status: 503,
      code: 'STORAGE_UNAVAILABLE',
      message: 'Photo storage (Backblaze B2) is not configured yet.',
    };
  }

  const eventId = formData.get('eventId');
  const uploadId = formData.get('uploadId');
  const file = formData.get('file');
  if (typeof eventId !== 'string' || typeof uploadId !== 'string' || !(file instanceof File)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'Choose an album and a valid photo file.',
    };
  }

  const contentType = file.type as PhotoMediaType;
  const prep = await preparePhotoUpload(
    actor,
    { uploadId, eventId, contentType, bytes: file.size },
    storage,
  );
  if (!prep.ok) return prep;

  if (prep.data.status === 'STAGED') {
    const weddingId = actor.scope === 'TEAM' ? actor.account.membership?.weddingId : undefined;
    const staged = weddingId ? await findPhotoById(weddingId, prep.data.id) : null;
    if (!staged?.stagingKey) {
      return {
        ok: false,
        status: 503,
        code: 'STORAGE_UNAVAILABLE',
        message: 'Could not stage upload.',
      };
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    await storage.putObjectBytes(staged.stagingKey, bytes, prep.data.contentType);
  }

  const completed = await completePhotoUpload(actor, prep.data.id, storage);
  if (!completed.ok) return completed;
  const [withPreview] = await attachPhotoPreviews(actor, [completed.data]);
  revalidatePath('/gallery');
  revalidatePath(`/gallery/${eventId}`);
  return { ok: true, data: withPreview ?? completed.data };
}

export async function reviewPhotoAction(
  photoId: string,
  decision: ReviewDecision,
): Promise<GalleryServiceResult<PhotoItem>> {
  const actor = await requireTeamActor();
  if ('ok' in actor) return actor;
  const result = await reviewPhoto(actor, photoId, { decision });
  if (result.ok) {
    revalidatePath('/gallery');
    revalidatePath('/gallery/moderation');
    revalidatePath(`/gallery/${result.data.eventId}`);
  }
  return result;
}

export async function removePhotoAction(
  photoId: string,
  eventId?: string,
): Promise<GalleryServiceResult<{ id: string; status: 'DELETING' | 'DELETED' }>> {
  const actor = await requireTeamActor();
  if ('ok' in actor) return actor;
  const result = await removePhoto(actor, photoId);
  if (result.ok) {
    revalidatePath('/gallery');
    revalidatePath('/gallery/moderation');
    if (eventId) revalidatePath(`/gallery/${eventId}`);
  }
  return result;
}

export async function getDownloadUrlAction(
  photoId: string,
  view: PhotoViewMode = 'DOWNLOAD',
): Promise<GalleryServiceResult<{ url: string; filename: string }>> {
  const actor = await requireTeamActor();
  if ('ok' in actor) return actor;
  if (photoStorageMode() === 'mock') {
    const weddingId = actor.scope === 'TEAM' ? actor.account.membership!.weddingId : '';
    const dataUrl = await resolvePreviewDataUrl(weddingId, photoId, 'image');
    if (!dataUrl) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Photo file unavailable.' };
    }
    return {
      ok: true,
      data: { url: dataUrl, filename: `wedding-photo-${photoId}.jpg` },
    };
  }
  const signed = await getPhotoSignedUrl(actor, photoId, view);
  if (!signed.ok) return signed;
  return {
    ok: true,
    data: { url: signed.data.url, filename: `wedding-photo-${photoId}.jpg` },
  };
}

export async function loadGalleryLinksAction(): Promise<
  GalleryServiceResult<{ items: GalleryLinkMeta[] }>
> {
  const account = await currentAccount();
  if (!account) {
    return { ok: false, status: 401, code: 'UNAUTHENTICATED', message: 'Sign in to continue.' };
  }
  return listGalleryLinks(account);
}

export async function createGalleryLinkAction(input: {
  expiresAt: string;
  eventId?: string;
  allowUpload: boolean;
}): Promise<GalleryServiceResult<{ link: GalleryLinkMeta; url: string }>> {
  const account = await currentAccount();
  if (!account) {
    return { ok: false, status: 401, code: 'UNAUTHENTICATED', message: 'Sign in to continue.' };
  }
  const origin = (process.env.APP_ORIGIN?.trim() || 'http://localhost:3000').replace(/\/+$/, '');
  const result = await createGalleryLink(
    account,
    {
      expiresAt: input.expiresAt,
      ...(input.eventId && { eventId: input.eventId }),
      allowUpload: input.allowUpload,
    },
    origin,
  );
  if (result.ok) revalidatePath('/gallery');
  return result;
}

export async function revokeGalleryLinkAction(
  grantId: string,
): Promise<GalleryServiceResult<{ id: string; revoked: true }>> {
  const account = await currentAccount();
  if (!account) {
    return { ok: false, status: 401, code: 'UNAUTHENTICATED', message: 'Sign in to continue.' };
  }
  const result = await revokeGalleryLink(account, grantId);
  if (result.ok) revalidatePath('/gallery');
  return result;
}

/**
 * Guest-facing scoped gallery loader using a private GALLERY token.
 * Never exposes guest contacts, private schedules, RSVPs, expenses or team info.
 */
export async function loadGuestGalleryAction(rawToken: string): Promise<
  GalleryServiceResult<{
    coupleName: string;
    thankYou: string | null;
    allowUpload: boolean;
    galleryEndAt: string | null;
    albums: AlbumListData['albums'];
    initialEventId: string | null;
    initialPhotos: PhotoWithPreview[];
    initialNextCursor: string | null;
    storageMode: AlbumListData['storageMode'];
  }>
> {
  const verified = await verifyGalleryLinkToken(rawToken);
  if (!verified.ok) return verified;

  const actor: PhotoActor = { scope: 'GUEST', grant: verified.data };
  const [albumsRes, wedding] = await Promise.all([
    listAlbums(actor),
    readWedding(verified.data.weddingId),
  ]);
  if (!albumsRes.ok) return albumsRes;

  const bride = wedding?.couple?.brideName?.trim() || '';
  const groom = wedding?.couple?.groomName?.trim() || '';
  const coupleName =
    bride && groom ? `${bride} & ${groom}` : bride || groom || 'Wedding Celebration';
  const thankYou = wedding?.site?.published?.thankYou?.trim() || null;

  const initialEventId = albumsRes.data.albums[0]?.id ?? null;
  let initialPhotos: PhotoWithPreview[] = [];
  let initialNextCursor: string | null = null;
  if (initialEventId) {
    const photosRes = await listAlbumPhotos(actor, initialEventId, { limit: 24 });
    if (photosRes.ok) {
      initialPhotos = await attachPhotoPreviews(actor, photosRes.data.items);
      initialNextCursor = photosRes.data.nextCursor;
    }
  }

  return {
    ok: true,
    data: {
      coupleName,
      thankYou,
      allowUpload: verified.data.allowUpload,
      galleryEndAt: albumsRes.data.galleryEndAt,
      albums: albumsRes.data.albums,
      initialEventId,
      initialPhotos,
      initialNextCursor,
      storageMode: albumsRes.data.storageMode,
    },
  };
}

export async function loadGuestAlbumPhotosAction(
  rawToken: string,
  eventId: string,
  cursor?: string | null,
): Promise<GalleryServiceResult<{ items: PhotoWithPreview[]; nextCursor: string | null }>> {
  const verified = await verifyGalleryLinkToken(rawToken);
  if (!verified.ok) return verified;
  const actor: PhotoActor = { scope: 'GUEST', grant: verified.data };
  const res = await listAlbumPhotos(actor, eventId, { limit: 24, cursor: cursor ?? null });
  if (!res.ok) return res;
  const items = await attachPhotoPreviews(actor, res.data.items);
  return { ok: true, data: { items, nextCursor: res.data.nextCursor } };
}

export async function uploadGuestPhotoAction(
  rawToken: string,
  formData: FormData,
): Promise<GalleryServiceResult<PhotoItem>> {
  const verified = await verifyGalleryLinkToken(rawToken);
  if (!verified.ok) return verified;
  if (!verified.data.allowUpload) {
    return {
      ok: false,
      status: 403,
      code: 'UPLOAD_FORBIDDEN',
      message: 'This gallery link does not allow uploading photos.',
    };
  }
  const storage = getPhotoStorage();
  if (!storage) {
    return {
      ok: false,
      status: 503,
      code: 'STORAGE_UNAVAILABLE',
      message: 'Photo storage is not configured yet.',
    };
  }
  const eventId = formData.get('eventId');
  const uploadId = formData.get('uploadId');
  const file = formData.get('file');
  if (typeof eventId !== 'string' || typeof uploadId !== 'string' || !(file instanceof File)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      message: 'Choose an album and a valid photo file.',
    };
  }
  const actor: PhotoActor = { scope: 'GUEST', grant: verified.data };
  const prep = await preparePhotoUpload(
    actor,
    { uploadId, eventId, contentType: file.type as PhotoMediaType, bytes: file.size },
    storage,
  );
  if (!prep.ok) return prep;

  if (prep.data.status === 'STAGED') {
    const staged = await findPhotoById(verified.data.weddingId, prep.data.id);
    if (!staged?.stagingKey) {
      return {
        ok: false,
        status: 503,
        code: 'STORAGE_UNAVAILABLE',
        message: 'Could not stage upload.',
      };
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    await storage.putObjectBytes(staged.stagingKey, bytes, prep.data.contentType);
  }

  return completePhotoUpload(actor, prep.data.id, storage);
}

export async function getGuestDownloadUrlAction(
  rawToken: string,
  photoId: string,
): Promise<GalleryServiceResult<{ url: string; filename: string }>> {
  const verified = await verifyGalleryLinkToken(rawToken);
  if (!verified.ok) return verified;
  if (photoStorageMode() === 'mock') {
    const photo = await findPhotoById(verified.data.weddingId, photoId);
    if (!photo || photo.status !== 'APPROVED') {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Photo not found.' };
    }
    if (verified.data.eventId && photo.eventId !== verified.data.eventId) {
      return { ok: false, status: 403, code: 'ALBUM_FORBIDDEN', message: 'Album out of scope.' };
    }
    const dataUrl = await resolvePreviewDataUrl(verified.data.weddingId, photoId, 'image');
    if (!dataUrl) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Photo unavailable.' };
    }
    return { ok: true, data: { url: dataUrl, filename: `wedding-photo-${photoId}.jpg` } };
  }
  const signed = await getPhotoSignedUrl(
    { scope: 'GUEST', grant: verified.data },
    photoId,
    'DOWNLOAD',
  );
  if (!signed.ok) return signed;
  return { ok: true, data: { url: signed.data.url, filename: `wedding-photo-${photoId}.jpg` } };
}
