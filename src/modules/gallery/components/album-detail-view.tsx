'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { GalleryShell } from '@/modules/gallery/components/gallery-shell';
import { PhotoUploadDrawer } from '@/modules/gallery/components/photo-upload-drawer';
import { PhotoViewerModal } from '@/modules/gallery/components/photo-viewer-modal';
import {
  getDownloadUrlAction,
  loadAlbumPhotosWithPreviewsAction,
  removePhotoAction,
  uploadTeamPhotoAction,
  type PhotoWithPreview,
} from '@/modules/gallery/gallery.actions';
import type { AlbumSummary } from '@/modules/gallery/photo.types';

export function AlbumDetailView({
  fullName,
  weddingName,
  weddingDateLabel,
  initials,
  weddingAvatarUrl,
  userAvatarUrl,
  showDayMode,
  album,
  allAlbums,
  initialPhotos,
  initialNextCursor,
  isExpired,
  storageMode,
}: {
  fullName: string;
  weddingName: string;
  weddingDateLabel: string;
  initials: string;
  weddingAvatarUrl?: string | null;
  userAvatarUrl?: string | null;
  showDayMode: boolean;
  album: AlbumSummary;
  allAlbums: AlbumSummary[];
  initialPhotos: PhotoWithPreview[];
  initialNextCursor: string | null;
  isExpired: boolean;
  storageMode: 's3' | 'mock' | 'unconfigured';
}) {
  const [photos, setPhotos] = useState<PhotoWithPreview[]>(initialPhotos);
  const [approvedCount, setApprovedCount] = useState(album.approvedCount);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [removing, setRemoving] = useState<PhotoWithPreview | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const removeDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = removeDialogRef.current;
    if (!dialog) return;
    if (removing) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [removing]);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError('');
    try {
      const res = await loadAlbumPhotosWithPreviewsAction(album.id, nextCursor);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setPhotos((old) => [...old, ...res.data.items]);
      setNextCursor(res.data.nextCursor);
    } catch {
      setError('Could not load more photos.');
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleDownload(photo: PhotoWithPreview) {
    setError('');
    try {
      const res = await getDownloadUrlAction(photo.id, 'DOWNLOAD');
      if (!res.ok) {
        setError(res.message);
        return;
      }
      const anchor = document.createElement('a');
      anchor.href = res.data.url;
      anchor.download = res.data.filename;
      anchor.click();
    } catch {
      setError('Could not prepare download.');
    }
  }

  async function confirmRemove() {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    setError('');
    try {
      const res = await removePhotoAction(removing.id, album.id);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setPhotos((old) => old.filter((p) => p.id !== removing.id));
      setApprovedCount((count) => Math.max(0, count - 1));
      setViewerIndex(null);
      setRemoving(null);
      setFeedback('Photo removed. New views and downloads are blocked immediately.');
    } catch {
      setError('Could not remove photo.');
    } finally {
      setRemoveBusy(false);
    }
  }

  return (
    <GalleryShell
      title={album.name}
      fullName={fullName}
      weddingName={weddingName}
      weddingDateLabel={weddingDateLabel}
      initials={initials}
      weddingAvatarUrl={weddingAvatarUrl}
      userAvatarUrl={userAvatarUrl}
      showDayMode={showDayMode}
      headerActions={
        <button
          type="button"
          disabled={isExpired}
          onClick={() => setUploadOpen(true)}
          className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary disabled:opacity-50"
        >
          + Upload <span className="max-[420px]:sr-only">to {album.name}</span>
        </button>
      }
    >
      <div className="space-y-2">
        <Link href="/gallery" className="text-label-md text-primary-container hover:underline">
          ← Photo Gallery
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-headline-lg text-primary">{album.name}</h1>
            <p className="mt-1 text-body-md text-on-surface-variant">
              {approvedCount} approved {approvedCount === 1 ? 'photo' : 'photos'}
              {album.localDate ? ` · ${album.localDate}` : ''}
            </p>
          </div>
          {(album.pendingCount ?? 0) > 0 && (
            <Link
              href={`/gallery/moderation?eventId=${album.id}`}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/50 px-4 text-label-lg text-on-tertiary-fixed"
            >
              Review pending ({album.pendingCount})
            </Link>
          )}
        </div>
      </div>

      {feedback && (
        <p
          role="status"
          className="rounded-xl bg-secondary-container/60 px-4 py-3 text-body-sm text-primary"
        >
          {feedback}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-error-container/70 px-4 py-3 text-body-sm text-on-error-container"
        >
          {error}
        </p>
      )}

      {photos.length === 0 ? (
        <section className="flex flex-col items-center gap-4 rounded-2xl border border-outline-variant bg-white p-10 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-surface-container-low text-primary">
            <span aria-hidden="true" className="symbol text-[28px]">
              photo_library
            </span>
          </span>
          <h2 className="font-display text-headline-md text-primary">
            No approved photos in {album.name} yet
          </h2>
          <p className="max-w-md text-body-md text-on-surface-variant">
            Upload photos directly as a team member, or approve guest submissions in the moderation
            queue.
          </p>
          <button
            type="button"
            disabled={isExpired}
            onClick={() => setUploadOpen(true)}
            className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary disabled:opacity-50"
          >
            + Upload photos
          </button>
        </section>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {photos.map((photo, idx) => (
              <li
                key={photo.id}
                className="group relative aspect-square overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-low"
              >
                <button
                  type="button"
                  onClick={() => setViewerIndex(idx)}
                  aria-label={`Open ${album.name} photo ${idx + 1}`}
                  className="h-full w-full cursor-pointer"
                >
                  {photo.thumbUrl || photo.displayUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photo.thumbUrl ?? photo.displayUrl}
                      alt={`${album.name} photo ${idx + 1}`}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-body-sm text-outline">
                      Photo
                    </div>
                  )}
                </button>
                <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-white/90 px-2 py-0.5 text-label-sm text-primary">
                  {photo.uploaderKind === 'TEAM' ? 'Team' : 'Guest'}
                </span>
                <div className="absolute right-2 bottom-2 flex gap-1.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => void handleDownload(photo)}
                    className="min-h-8 cursor-pointer rounded-lg bg-white/95 px-2.5 text-label-sm text-primary shadow-sm hover:bg-white"
                  >
                    Download
                  </button>
                  <button
                    type="button"
                    onClick={() => setRemoving(photo)}
                    className="min-h-8 cursor-pointer rounded-lg bg-white/95 px-2.5 text-label-sm text-error shadow-sm hover:bg-white"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>

          {nextCursor && (
            <div className="text-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadMore()}
                className="min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-white px-5 py-2 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-50"
              >
                {loadingMore ? 'Loading…' : 'Load more'}
              </button>
            </div>
          )}
        </>
      )}

      <PhotoUploadDrawer
        open={uploadOpen}
        albums={allAlbums}
        defaultEventId={album.id}
        mode="TEAM"
        storageMode={storageMode}
        onClose={() => setUploadOpen(false)}
        onUploadFile={uploadTeamPhotoAction}
        onComplete={(uploaded) => {
          const added = uploaded.filter(
            (photo): photo is PhotoWithPreview =>
              photo.eventId === album.id && photo.status === 'APPROVED',
          );
          if (added.length) {
            setPhotos((old) => [...added, ...old]);
            setApprovedCount((count) => count + added.length);
          }
        }}
      />

      <PhotoViewerModal
        photos={photos}
        index={viewerIndex}
        albumName={album.name}
        canRemove
        onClose={() => setViewerIndex(null)}
        onChangeIndex={setViewerIndex}
        onDownload={(photo) => void handleDownload(photo)}
        onRemove={(photo) => {
          setViewerIndex(null);
          setRemoving(photo);
        }}
      />

      <dialog
        ref={removeDialogRef}
        aria-labelledby="remove-photo-title"
        onCancel={(e) => {
          if (removeBusy) e.preventDefault();
          else setRemoving(null);
        }}
        onClose={() => {
          if (!removeBusy && removing) setRemoving(null);
        }}
        className="fixed inset-0 m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl border border-outline-variant bg-white p-6 text-on-surface shadow-dashboard open:flex open:flex-col backdrop:bg-primary/40"
      >
        <h2 id="remove-photo-title" className="font-display text-headline-md text-primary">
          Remove this photo?
        </h2>
        <p className="mt-2 text-body-sm text-on-surface-variant">
          New views and downloads stop immediately. Existing short-lived signed links may work until
          they expire.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={removeBusy}
            onClick={() => setRemoving(null)}
            className="min-h-10 cursor-pointer rounded-xl border border-outline-variant px-4 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={removeBusy}
            onClick={() => void confirmRemove()}
            className="min-h-10 cursor-pointer rounded-xl bg-error px-4 text-label-lg text-white hover:opacity-90 disabled:opacity-50"
          >
            {removeBusy ? 'Removing…' : 'Remove photo'}
          </button>
        </div>
      </dialog>
    </GalleryShell>
  );
}
