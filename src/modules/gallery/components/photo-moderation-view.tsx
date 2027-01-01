'use client';

import Link from 'next/link';
import { useState } from 'react';
import { GalleryShell } from '@/modules/gallery/components/gallery-shell';
import {
  loadModerationPhotosAction,
  reviewPhotoAction,
  type PhotoWithPreview,
} from '@/modules/gallery/gallery.actions';
import type { AlbumSummary, ReviewDecision } from '@/modules/gallery/photo.types';

export function PhotoModerationView({
  fullName,
  weddingName,
  weddingDateLabel,
  initials,
  weddingAvatarUrl,
  userAvatarUrl,
  showDayMode,
  albums,
  initialStatus,
  initialEventId,
  initialPhotos,
}: {
  fullName: string;
  weddingName: string;
  weddingDateLabel: string;
  initials: string;
  weddingAvatarUrl?: string | null;
  userAvatarUrl?: string | null;
  showDayMode: boolean;
  albums: AlbumSummary[];
  initialStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  initialEventId: string;
  initialPhotos: PhotoWithPreview[];
}) {
  const [status, setStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED'>(initialStatus);
  const [eventId, setEventId] = useState(initialEventId);
  const [photos, setPhotos] = useState<PhotoWithPreview[]>(initialPhotos);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  async function refresh(nextStatus: 'PENDING' | 'APPROVED' | 'REJECTED', nextEventId: string) {
    setLoading(true);
    setError('');
    try {
      const res = await loadModerationPhotosAction(nextStatus, nextEventId || undefined);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setPhotos(res.data.items);
    } catch {
      setError('Could not load photos.');
    } finally {
      setLoading(false);
    }
  }

  async function decide(photo: PhotoWithPreview, decision: ReviewDecision) {
    if (busyId) return;
    setBusyId(photo.id);
    setError('');
    setFeedback('');
    try {
      const res = await reviewPhotoAction(photo.id, decision);
      if (!res.ok) {
        setError(res.message);
        if (res.status === 409) {
          await refresh(status, eventId);
        }
        return;
      }
      setPhotos((old) => old.filter((item) => item.id !== photo.id));
      setFeedback(
        decision === 'APPROVE'
          ? `Approved and published to ${photo.eventName ?? 'its album'}.`
          : 'Photo rejected. It stays hidden and will be deleted 7 days after review.',
      );
    } catch {
      setError('Connection failed while saving review decision.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <GalleryShell
      title="Photo Moderation"
      fullName={fullName}
      weddingName={weddingName}
      weddingDateLabel={weddingDateLabel}
      initials={initials}
      weddingAvatarUrl={weddingAvatarUrl}
      userAvatarUrl={userAvatarUrl}
      showDayMode={showDayMode}
    >
      <div className="space-y-2">
        <Link href="/gallery" className="text-label-md text-primary-container hover:underline">
          ← Photo Gallery
        </Link>
        <h1 className="font-display text-headline-lg text-primary">Photo Moderation</h1>
        <p className="text-body-md text-on-surface-variant">
          Review guest photo submissions. Only the first decision takes effect.
        </p>
      </div>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-outline-variant bg-white p-4">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Review status">
          {(
            [
              ['PENDING', 'Pending'],
              ['APPROVED', 'Approved'],
              ['REJECTED', 'Rejected'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={status === value}
              onClick={() => {
                setStatus(value);
                void refresh(value, eventId);
              }}
              className={`min-h-10 cursor-pointer rounded-full px-4 text-label-md ${
                status === value
                  ? 'bg-primary-container text-white'
                  : 'border border-outline-variant bg-white text-on-surface-variant hover:bg-surface-container-low'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by wedding event"
          value={eventId}
          onChange={(e) => {
            setEventId(e.target.value);
            void refresh(status, e.target.value);
          }}
          className="min-h-10 rounded-xl border border-outline-variant bg-white px-3 text-body-sm"
        >
          <option value="">All events</option>
          {albums.map((album) => (
            <option key={album.id} value={album.id}>
              {album.name}
            </option>
          ))}
        </select>
      </section>

      {status === 'REJECTED' && (
        <p className="rounded-xl border border-outline-variant bg-white px-4 py-3 text-body-sm text-on-surface-variant">
          Rejected photos remain hidden from guests and are automatically removed 7 days after
          review.
        </p>
      )}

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

      {loading ? (
        <p role="status" className="text-body-sm text-on-surface-variant">
          Loading photos…
        </p>
      ) : photos.length === 0 ? (
        <section className="rounded-2xl border border-outline-variant bg-white p-10 text-center">
          <h2 className="font-display text-headline-md text-primary">
            {status === 'PENDING' ? 'All caught up' : `No ${status.toLowerCase()} photos`}
          </h2>
          <p className="mt-2 text-body-sm text-on-surface-variant">
            {status === 'PENDING'
              ? 'No guest submissions are waiting for approval right now.'
              : 'Try switching tabs or event filters.'}
          </p>
        </section>
      ) : (
        <ul className="columns-1 gap-4 sm:columns-2 lg:columns-3">
          {photos.map((photo) => {
            const busy = busyId === photo.id;
            const hasDimensions = Boolean(photo.width && photo.height);
            return (
              <li
                key={photo.id}
                className="mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-outline-variant bg-white shadow-ambient"
              >
                <div
                  className={`relative w-full overflow-hidden bg-surface-container-low ${
                    hasDimensions ? '' : 'aspect-[4/3]'
                  }`}
                  style={
                    hasDimensions ? { aspectRatio: `${photo.width} / ${photo.height}` } : undefined
                  }
                >
                  {photo.thumbUrl || photo.displayUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photo.thumbUrl ?? photo.displayUrl}
                      alt={`${photo.eventName ?? 'Wedding'} submission`}
                      loading="lazy"
                      className="block h-full w-full object-cover"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-body-sm text-outline">
                      Preview unavailable
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-primary-fixed/40 px-2.5 py-0.5 text-label-sm text-primary">
                      {photo.eventName ?? 'Album'}
                    </span>
                    <span className="text-body-sm text-on-surface-variant">
                      {photo.uploaderKind === 'TEAM' ? 'Team upload' : 'Guest submission'}
                    </span>
                  </div>
                  <p className="text-body-sm text-on-surface-variant tabular-nums">
                    {photo.width && photo.height ? `${photo.width}×${photo.height} px` : ''}
                    {photo.bytes ? ` · ${(photo.bytes / 1024).toFixed(0)} KB` : ''}
                  </p>
                  {status === 'PENDING' && (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void decide(photo, 'APPROVE')}
                        className="min-h-11 flex-1 cursor-pointer rounded-xl bg-primary-container px-4 text-label-lg text-white hover:bg-primary disabled:opacity-50"
                      >
                        {busy ? 'Saving…' : 'Approve & publish'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void decide(photo, 'REJECT')}
                        className="min-h-11 cursor-pointer rounded-xl border border-error/40 bg-white px-4 text-label-lg text-error hover:bg-error-container/40 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </GalleryShell>
  );
}
