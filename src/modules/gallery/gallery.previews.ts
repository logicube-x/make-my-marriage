import 'server-only';
import { findPhotoById } from '@/modules/gallery/photo.repository';
import { getPhotoSignedUrl, type PhotoActor } from '@/modules/gallery/photo.service';
import { MAX_PHOTO_BYTES, type AlbumSummary, type PhotoItem } from '@/modules/gallery/photo.types';
import { getPhotoStorage, photoStorageMode } from '@/server/integrations/r2/storage';

export type PhotoWithPreview = PhotoItem & {
  thumbUrl?: string;
  displayUrl?: string;
};

export async function resolvePreviewDataUrl(
  weddingId: string,
  photoId: string,
  kind: 'thumb' | 'image',
): Promise<string | undefined> {
  if (photoStorageMode() !== 'mock') return undefined;
  const storage = getPhotoStorage();
  if (!storage) return undefined;
  const photo = await findPhotoById(weddingId, photoId);
  if (!photo) return undefined;
  const key = kind === 'thumb' ? photo.thumbKey : photo.imageKey;
  if (!key) return undefined;
  const bytes = await storage.getObjectBytes(key, MAX_PHOTO_BYTES).catch(() => null);
  if (!bytes) return undefined;
  const mime =
    kind === 'thumb' && key.endsWith('.webp') ? 'image/webp' : (photo.mediaType ?? 'image/jpeg');
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

export async function attachPhotoPreviews(
  actor: PhotoActor,
  items: PhotoItem[],
): Promise<PhotoWithPreview[]> {
  const mode = photoStorageMode();
  if (mode === 'unconfigured' || items.length === 0) return items;

  const weddingId =
    actor.scope === 'TEAM' ? actor.account.membership?.weddingId : actor.grant.weddingId;
  if (!weddingId) return items;

  return Promise.all(
    items.map(async (item) => {
      if (mode === 'mock') {
        const [thumbUrl, displayUrl] = await Promise.all([
          resolvePreviewDataUrl(weddingId, item.id, 'thumb'),
          resolvePreviewDataUrl(weddingId, item.id, 'image'),
        ]);
        return {
          ...item,
          ...(thumbUrl && { thumbUrl }),
          ...(displayUrl && { displayUrl }),
        };
      }
      const [thumb, display] = await Promise.all([
        getPhotoSignedUrl(actor, item.id, 'THUMBNAIL'),
        getPhotoSignedUrl(actor, item.id, 'DISPLAY'),
      ]);
      return {
        ...item,
        ...(thumb.ok && { thumbUrl: thumb.data.url }),
        ...(display.ok && { displayUrl: display.data.url }),
      };
    }),
  );
}

export async function attachAlbumCovers(
  actor: PhotoActor,
  albums: AlbumSummary[],
): Promise<Record<string, string>> {
  const mode = photoStorageMode();
  if (mode === 'unconfigured') return {};

  const weddingId =
    actor.scope === 'TEAM' ? actor.account.membership?.weddingId : actor.grant.weddingId;
  if (!weddingId) return {};

  const entries = await Promise.all(
    albums
      .filter((album): album is AlbumSummary & { coverPhotoId: string } =>
        Boolean(album.coverPhotoId),
      )
      .map(async (album) => {
        if (mode === 'mock') {
          const url = await resolvePreviewDataUrl(weddingId, album.coverPhotoId, 'thumb');
          return url ? ([album.id, url] as const) : null;
        }
        const signed = await getPhotoSignedUrl(actor, album.coverPhotoId, 'THUMBNAIL');
        return signed.ok ? ([album.id, signed.data.url] as const) : null;
      }),
  );

  const covers: Record<string, string> = {};
  for (const entry of entries) {
    if (entry) covers[entry[0]] = entry[1];
  }
  return covers;
}
