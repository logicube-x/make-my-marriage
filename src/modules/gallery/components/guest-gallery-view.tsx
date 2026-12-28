'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PhotoUploadDrawer } from '@/modules/gallery/components/photo-upload-drawer';
import { PhotoViewerModal } from '@/modules/gallery/components/photo-viewer-modal';
import {
  getGuestDownloadUrlAction,
  loadGuestAlbumPhotosAction,
  loadGuestGalleryAction,
  uploadGuestPhotoAction,
  type PhotoWithPreview,
} from '@/modules/gallery/gallery.actions';
import type { AlbumSummary } from '@/modules/gallery/photo.types';

function readTokenFromHash(): string {
  const hash = window.location.hash.replace(/^#/, '');
  return new URLSearchParams(hash).get('token') ?? '';
}

function formatExpiry(iso: string) {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'long' }).format(new Date(iso));
}

export function GuestGalleryView() {
  const [token, setToken] = useState('');
  const tokenRef = useRef('');
  const requestIdRef = useRef(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [coupleName, setCoupleName] = useState('');
  const [thankYou, setThankYou] = useState<string | null>(null);
  const [allowUpload, setAllowUpload] = useState(false);
  const [galleryEndAt, setGalleryEndAt] = useState<string | null>(null);
  const [storageMode, setStorageMode] = useState<'s3' | 'mock' | 'unconfigured'>('unconfigured');
  const [albums, setAlbums] = useState<AlbumSummary[]>([]);
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [photos, setPhotos] = useState<PhotoWithPreview[]>([]);
  const [albumLoading, setAlbumLoading] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  const getActiveToken = useCallback(() => {
    const current = tokenRef.current || token || readTokenFromHash();
    if (current && !tokenRef.current) tokenRef.current = current;
    return current;
  }, [token]);

  const load = useCallback(async (raw: string, isActive: () => boolean = () => true) => {
    const reqId = ++requestIdRef.current;
    tokenRef.current = raw;
    setToken(raw);
    setLoading(true);
    setError('');
    if (!raw) {
      setError('Open your private wedding gallery link to browse approved photos.');
      setLoading(false);
      return;
    }
    try {
      const res = await loadGuestGalleryAction(raw);
      if (!isActive() || reqId !== requestIdRef.current) return;
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setCoupleName(res.data.coupleName);
      setThankYou(res.data.thankYou);
      setAllowUpload(res.data.allowUpload);
      setGalleryEndAt(res.data.galleryEndAt);
      setStorageMode(res.data.storageMode);
      setAlbums(res.data.albums);
      setActiveEventId(res.data.initialEventId);
      setPhotos(res.data.initialPhotos);
      setNextCursor(res.data.initialNextCursor);
    } catch {
      if (!isActive() || reqId !== requestIdRef.current) return;
      setError('Could not load this gallery link.');
    } finally {
      if (isActive() && reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    void load(readTokenFromHash(), () => active);
    function onHashChange() {
      void load(readTokenFromHash(), () => active);
    }
    window.addEventListener('hashchange', onHashChange);
    return () => {
      active = false;
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [load]);

  async function selectAlbum(eventId: string) {
    const reqId = ++requestIdRef.current;
    const activeToken = getActiveToken();
    setActiveEventId(eventId);
    setAlbumLoading(true);
    setPhotos([]);
    setNextCursor(null);
    setError('');
    try {
      const res = await loadGuestAlbumPhotosAction(activeToken, eventId);
      if (reqId !== requestIdRef.current) return;
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setPhotos(res.data.items);
      setNextCursor(res.data.nextCursor);
    } catch {
      if (reqId !== requestIdRef.current) return;
      setError('Could not load album photos.');
    } finally {
      if (reqId === requestIdRef.current) {
        setAlbumLoading(false);
      }
    }
  }

  async function handleDownload(photo: PhotoWithPreview) {
    try {
      const res = await getGuestDownloadUrlAction(getActiveToken(), photo.id);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      const anchor = document.createElement('a');
      anchor.href = res.data.url;
      anchor.download = res.data.filename;
      anchor.click();
    } catch {
      setError('Could not download photo.');
    }
  }

  const activeAlbum = albums.find((a) => a.id === activeEventId);

  if (loading) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-5xl items-center justify-center p-6">
        <p role="status" className="text-body-md text-on-surface-variant">
          Opening wedding gallery…
        </p>
      </main>
    );
  }

  if (error && !albums.length) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg items-center justify-center p-6">
        <section className="w-full rounded-2xl border border-outline-variant bg-white p-8 text-center shadow-sm">
          <h1 className="font-display text-headline-md text-primary">Wedding Photo Gallery</h1>
          <p role="alert" className="mt-3 text-body-md text-on-surface-variant">
            {error}
          </p>
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-dvh bg-surface text-on-surface">
      <header className="border-b border-outline-variant bg-white px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-label-sm tracking-widest text-secondary uppercase">
              Shared Wedding Gallery
            </p>
            <h1 className="font-display text-headline-md text-primary">{coupleName}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {galleryEndAt && (
              <span className="rounded-full bg-tertiary-fixed/60 px-3 py-1 text-label-sm text-on-tertiary-fixed">
                Available until {formatExpiry(galleryEndAt)}
              </span>
            )}
            {allowUpload && albums.length > 0 && (
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 text-label-lg text-white hover:bg-primary"
              >
                + Add photos
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
        {thankYou && (
          <section className="rounded-2xl border border-outline-variant bg-white p-6 text-center shadow-ambient">
            <p className="text-label-sm tracking-widest text-secondary uppercase">
              A note from the couple
            </p>
            <p className="mx-auto mt-2 max-w-2xl font-display text-headline-md text-primary">
              {thankYou}
            </p>
          </section>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-error-container/70 px-4 py-3 text-body-sm text-on-error-container"
          >
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Event albums">
          {albums.map((album) => {
            const active = album.id === activeEventId;
            return (
              <button
                key={album.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => void selectAlbum(album.id)}
                className={`min-h-10 cursor-pointer rounded-full px-4 text-label-md ${
                  active
                    ? 'bg-primary-container text-white'
                    : 'border border-outline-variant bg-white text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                {album.name} ({album.approvedCount})
              </button>
            );
          })}
        </div>

        {albumLoading ? (
          <div
            role="status"
            aria-label="Loading album photos"
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
          >
            {[0, 1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="aspect-square animate-pulse rounded-2xl bg-surface-container-high"
              />
            ))}
          </div>
        ) : photos.length === 0 ? (
          <section className="rounded-2xl border border-outline-variant bg-white p-10 text-center">
            <h2 className="font-display text-headline-md text-primary">
              No published photos in {activeAlbum?.name ?? 'this album'} yet
            </h2>
            <p className="mt-2 text-body-sm text-on-surface-variant">
              Check back soon for approved wedding memories.
            </p>
          </section>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {photos.map((photo, idx) => (
              <li
                key={photo.id}
                className="group relative aspect-square overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-low"
              >
                <button
                  type="button"
                  onClick={() => setViewerIndex(idx)}
                  aria-label={`View photo ${idx + 1}`}
                  className="h-full w-full cursor-pointer"
                >
                  {photo.thumbUrl || photo.displayUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photo.thumbUrl ?? photo.displayUrl}
                      alt={`${activeAlbum?.name ?? 'Wedding'} photo ${idx + 1}`}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-body-sm text-outline">
                      Photo
                    </div>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownload(photo)}
                  className="absolute right-2 bottom-2 min-h-8 cursor-pointer rounded-lg bg-white/95 px-2.5 text-label-sm text-primary shadow-sm hover:bg-white"
                >
                  Download
                </button>
              </li>
            ))}
          </ul>
        )}

        {nextCursor && activeEventId && (
          <div className="text-center">
            <button
              type="button"
              onClick={async () => {
                const res = await loadGuestAlbumPhotosAction(
                  getActiveToken(),
                  activeEventId,
                  nextCursor,
                );
                if (res.ok) {
                  setPhotos((old) => [...old, ...res.data.items]);
                  setNextCursor(res.data.nextCursor);
                }
              }}
              className="min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-white px-5 text-label-lg text-primary hover:bg-surface-container-low"
            >
              Load more
            </button>
          </div>
        )}
      </main>

      <PhotoViewerModal
        photos={photos}
        index={viewerIndex}
        albumName={activeAlbum?.name ?? 'Gallery'}
        onClose={() => setViewerIndex(null)}
        onChangeIndex={setViewerIndex}
        onDownload={(photo) => void handleDownload(photo)}
      />

      {allowUpload && (
        <PhotoUploadDrawer
          open={uploadOpen}
          albums={albums}
          {...(activeEventId && { defaultEventId: activeEventId })}
          mode="GUEST"
          storageMode={storageMode}
          onClose={() => setUploadOpen(false)}
          onUploadFile={(formData) => uploadGuestPhotoAction(getActiveToken(), formData)}
        />
      )}
    </div>
  );
}
