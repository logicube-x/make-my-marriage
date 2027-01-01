'use client';

import Link from 'next/link';
import { useState } from 'react';
import { GalleryShareDrawer } from '@/modules/gallery/components/gallery-share-drawer';
import { GalleryShell } from '@/modules/gallery/components/gallery-shell';
import { PhotoUploadDrawer } from '@/modules/gallery/components/photo-upload-drawer';
import { uploadTeamPhotoAction } from '@/modules/gallery/gallery.actions';
import type { AlbumListData, AlbumSummary, GalleryLinkMeta } from '@/modules/gallery/photo.types';

function formatExpiry(iso: string) {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'long' }).format(new Date(iso));
}

function formatEventDate(localDate: string) {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(localDate + 'T00:00:00Z'));
}

export function GalleryDashboardView({
  fullName,
  weddingName,
  weddingDateLabel,
  initials,
  weddingAvatarUrl,
  userAvatarUrl,
  showDayMode,
  initialData,
  initialLinks,
  initialCovers,
  localOnly,
}: {
  fullName: string;
  weddingName: string;
  weddingDateLabel: string;
  initials: string;
  weddingAvatarUrl?: string | null;
  userAvatarUrl?: string | null;
  showDayMode: boolean;
  initialData: AlbumListData;
  initialLinks: GalleryLinkMeta[];
  initialCovers: Record<string, string>;
  localOnly: boolean;
}) {
  const [albums, setAlbums] = useState<AlbumSummary[]>(initialData.albums);
  const [links, setLinks] = useState<GalleryLinkMeta[]>(initialLinks);
  const [covers, setCovers] = useState<Record<string, string>>(initialCovers);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const totalApproved = albums.reduce((sum, album) => sum + album.approvedCount, 0);
  const totalPending = albums.reduce((sum, album) => sum + (album.pendingCount ?? 0), 0);
  const activeLinks = links.filter((link) => link.active).length;

  return (
    <GalleryShell
      title="Photo Gallery"
      fullName={fullName}
      weddingName={weddingName}
      weddingDateLabel={weddingDateLabel}
      initials={initials}
      weddingAvatarUrl={weddingAvatarUrl}
      userAvatarUrl={userAvatarUrl}
      showDayMode={showDayMode}
      headerActions={
        !localOnly && (
          <button
            type="button"
            disabled={!albums.length || initialData.isExpired}
            onClick={() => setUploadOpen(true)}
            className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary disabled:opacity-50"
          >
            + Upload <span className="max-[420px]:sr-only">photos</span>
          </button>
        )
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-headline-lg text-primary">Photo Gallery</h1>
          <p className="mt-1 text-body-md text-on-surface-variant">
            Organise event albums, review guest submissions, and share memories.
          </p>
        </div>
        {!localOnly && (
          <div className="flex flex-wrap gap-2">
            <Link
              href="/gallery/thanks"
              className="inline-flex min-h-10 items-center rounded-xl border border-outline-variant bg-white px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low"
            >
              Thank-you &amp; send
            </Link>
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="min-h-10 cursor-pointer rounded-xl border border-outline-variant bg-white px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low"
            >
              Share gallery
            </button>
            <Link
              href="/gallery/moderation"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-outline-variant bg-white px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low"
            >
              <span>Moderation queue</span>
              {totalPending > 0 && (
                <span className="rounded-full bg-tertiary-fixed px-2 py-0.5 text-label-sm text-on-tertiary-fixed tabular-nums">
                  {totalPending}
                </span>
              )}
            </Link>
          </div>
        )}
      </div>

      {localOnly ? (
        <div
          role="note"
          className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-4 text-body-sm text-on-tertiary-fixed"
        >
          You are signed in with a local draft account. Photo Gallery requires a verified account
          with a saved wedding workspace.
        </div>
      ) : (
        <>
          {initialData.isExpired ? (
            <div
              role="alert"
              className="rounded-xl border border-error/30 bg-error-container/60 px-4 py-3 text-body-sm text-on-error-container"
            >
              This wedding photo gallery expired on{' '}
              {initialData.galleryEndAt ? formatExpiry(initialData.galleryEndAt) : 'its end date'}.
              Guest access and new uploads are now closed.
            </div>
          ) : initialData.expiringSoon && initialData.galleryEndAt ? (
            <div
              role="status"
              className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/50 px-4 py-3 text-body-sm text-on-tertiary-fixed"
            >
              Gallery access closes on <strong>{formatExpiry(initialData.galleryEndAt)}</strong>.
              Remind guests to download their favourites before expiry.
            </div>
          ) : initialData.galleryEndAt ? (
            <div className="rounded-xl border border-outline-variant bg-white px-4 py-3 text-body-sm text-on-surface-variant">
              Gallery access closes on{' '}
              <strong className="text-primary">{formatExpiry(initialData.galleryEndAt)}</strong> ·
              Guests can browse and download until then.
            </div>
          ) : (
            <div className="rounded-xl border border-outline-variant bg-white px-4 py-3 text-body-sm text-on-surface-variant">
              Set your wedding date in{' '}
              <Link href="/onboarding" className="text-primary underline underline-offset-2">
                Overview
              </Link>{' '}
              to calculate the 6-month gallery expiry.
            </div>
          )}

          {initialData.storageMode === 'unconfigured' && (
            <div
              role="note"
              className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 px-4 py-3 text-body-sm text-on-tertiary-fixed"
            >
              Backblaze B2 photo storage is not configured on this environment yet. Albums remain
              visible and uploads will unlock once storage environment variables are added.
            </div>
          )}

          <section
            aria-label="Gallery summary"
            className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-5"
          >
            <div className="rounded-xl border border-outline-variant bg-white p-5">
              <p className="text-label-md text-on-surface-variant">Approved photos</p>
              <p className="mt-2 font-display text-headline-md text-primary tabular-nums">
                {totalApproved}
              </p>
            </div>
            <div className="rounded-xl border border-outline-variant bg-white p-5">
              <p className="text-label-md text-on-surface-variant">Pending review</p>
              <p className="mt-2 font-display text-headline-md text-primary tabular-nums">
                {totalPending}
              </p>
            </div>
            <div className="rounded-xl border border-outline-variant bg-white p-5">
              <p className="text-label-md text-on-surface-variant">Active share links</p>
              <p className="mt-2 font-display text-headline-md text-primary tabular-nums">
                {activeLinks}
              </p>
            </div>
          </section>

          {albums.length === 0 ? (
            <section className="flex flex-col items-center gap-4 rounded-2xl border border-outline-variant bg-white p-10 text-center">
              <span className="grid size-14 place-items-center rounded-full bg-surface-container-low text-primary">
                <span aria-hidden="true" className="symbol text-[28px]">
                  photo_library
                </span>
              </span>
              <h2 className="font-display text-headline-md text-primary">No event albums yet</h2>
              <p className="max-w-md text-body-md text-on-surface-variant">
                Every wedding function automatically gets its own photo album. Create your first
                event to start collecting memories.
              </p>
              <Link
                href="/events"
                className="inline-flex min-h-11 items-center rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary"
              >
                Go to Events
              </Link>
            </section>
          ) : (
            <section
              aria-label="Event albums"
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              {albums.map((album) => {
                const cover = covers[album.id];
                return (
                  <Link
                    key={album.id}
                    href={`/gallery/${album.id}`}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-outline-variant bg-white shadow-ambient transition-shadow hover:shadow-dashboard"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-container-low">
                      {cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={cover}
                          alt={`${album.name} album cover`}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-outline">
                          <span aria-hidden="true" className="symbol text-[36px]">
                            photo_library
                          </span>
                        </div>
                      )}
                      {(album.pendingCount ?? 0) > 0 && (
                        <span className="absolute top-3 right-3 rounded-full bg-tertiary-fixed px-2.5 py-1 text-label-sm text-on-tertiary-fixed">
                          {album.pendingCount} pending
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-display text-headline-md text-primary">{album.name}</h2>
                        <span className="shrink-0 rounded-full bg-secondary-container/70 px-2.5 py-0.5 text-label-sm text-primary tabular-nums">
                          {album.approvedCount} {album.approvedCount === 1 ? 'photo' : 'photos'}
                        </span>
                      </div>
                      <p className="text-body-sm text-on-surface-variant">
                        {album.localDate
                          ? formatEventDate(album.localDate)
                          : 'Date to be confirmed'}
                      </p>
                      <span className="mt-auto pt-2 text-label-md text-primary-container group-hover:underline">
                        Open album →
                      </span>
                    </div>
                  </Link>
                );
              })}
            </section>
          )}
        </>
      )}

      <PhotoUploadDrawer
        open={uploadOpen}
        albums={albums}
        mode="TEAM"
        storageMode={initialData.storageMode}
        onClose={() => setUploadOpen(false)}
        onUploadFile={uploadTeamPhotoAction}
        onComplete={(uploaded) => {
          setAlbums((old) =>
            old.map((album) => {
              const count = uploaded.filter(
                (photo) => photo.eventId === album.id && photo.status === 'APPROVED',
              ).length;
              return count ? { ...album, approvedCount: album.approvedCount + count } : album;
            }),
          );
          const firstWithPreview = uploaded.find(
            (photo): photo is typeof photo & { thumbUrl?: string } =>
              photo.status === 'APPROVED' && 'thumbUrl' in photo,
          );
          if (firstWithPreview?.thumbUrl) {
            setCovers((old) => ({
              ...old,
              [firstWithPreview.eventId]: firstWithPreview.thumbUrl!,
            }));
          }
        }}
      />

      <GalleryShareDrawer
        open={shareOpen}
        albums={albums}
        links={links}
        galleryEndAt={initialData.galleryEndAt}
        isExpired={initialData.isExpired}
        expiringSoon={initialData.expiringSoon}
        onClose={() => setShareOpen(false)}
        onLinksChange={setLinks}
      />
    </GalleryShell>
  );
}
