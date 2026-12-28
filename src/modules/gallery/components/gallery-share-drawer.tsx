'use client';

import { useEffect, useRef, useState } from 'react';
import {
  createGalleryLinkAction,
  revokeGalleryLinkAction,
} from '@/modules/gallery/gallery.actions';
import type { AlbumSummary, GalleryLinkMeta } from '@/modules/gallery/photo.types';

function formatDate(iso: string) {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(iso));
}

export function GalleryShareDrawer({
  open,
  albums,
  links,
  galleryEndAt,
  isExpired,
  expiringSoon,
  onClose,
  onLinksChange,
}: {
  open: boolean;
  albums: AlbumSummary[];
  links: GalleryLinkMeta[];
  galleryEndAt: string | null;
  isExpired: boolean;
  expiringSoon: boolean;
  onClose: () => void;
  onLinksChange: (next: GalleryLinkMeta[]) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const maxDate = galleryEndAt ? galleryEndAt.slice(0, 10) : '';

  const [scopeEventId, setScopeEventId] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [allowUpload, setAllowUpload] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdUrl, setCreatedUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      const defaultDate = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
      setExpiresOn(maxDate && defaultDate > maxDate ? maxDate : defaultDate);
      setScopeEventId('');
      setAllowUpload(false);
      setError('');
      setCreatedUrl('');
      setCopied(false);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, maxDate]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !expiresOn) return;
    setBusy(true);
    setError('');
    try {
      const expiresAt = new Date(`${expiresOn}T23:59:59.000Z`).toISOString();
      const res = await createGalleryLinkAction({
        expiresAt,
        ...(scopeEventId && { eventId: scopeEventId }),
        allowUpload,
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setCreatedUrl(res.data.url);
      onLinksChange([res.data.link, ...links]);
    } catch {
      setError('Could not create the gallery link.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(grantId: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await revokeGalleryLinkAction(grantId);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      onLinksChange(
        links.map((item) =>
          item.id === grantId
            ? { ...item, active: false, revokedAt: new Date().toISOString() }
            : item,
        ),
      );
    } catch {
      setError('Could not revoke link.');
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(createdUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const albumNames = new Map(albums.map((a) => [a.id, a.name]));

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="gallery-share-title"
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else onClose();
      }}
      onClose={() => {
        if (!busy && open) onClose();
      }}
      className="fixed inset-0 m-auto max-h-[92dvh] w-[min(36rem,calc(100%-1.5rem))] overflow-y-auto rounded-2xl border border-outline-variant bg-surface p-0 text-on-surface shadow-dashboard open:flex open:flex-col backdrop:bg-primary/40 sm:mr-0 sm:ml-auto sm:h-dvh sm:max-h-dvh sm:w-[min(34rem,100%)] sm:rounded-r-none"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-outline-variant bg-white px-5 py-4 sm:px-6">
        <div>
          <p className="text-label-sm tracking-wider text-secondary uppercase">Gallery privacy</p>
          <h2 id="gallery-share-title" className="font-display text-headline-md text-primary">
            Share &amp; expiry settings
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close"
          className="grid size-10 cursor-pointer place-items-center rounded-xl border border-outline-variant text-on-surface-variant hover:bg-surface-container-low disabled:opacity-50"
        >
          <span aria-hidden="true" className="symbol text-[20px]">
            close
          </span>
        </button>
      </div>

      <div className="flex-1 space-y-5 p-5 sm:p-6">
        <section className="rounded-xl border border-outline-variant bg-white p-4 text-body-sm text-on-surface-variant">
          <h3 className="text-label-lg text-primary">Retention policy</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Approved photos &amp; thumbnails expire 6 months after the wedding date.</li>
            <li>Rejected guest photos are removed 7 days after review.</li>
            <li>Unfinished staged uploads are removed after 24 hours.</li>
          </ul>
          <p className="mt-2.5 text-primary">
            {galleryEndAt
              ? `Final access date: ${formatDate(galleryEndAt)}`
              : 'Set your wedding date in Overview to calculate the 6-month expiry deadline.'}
          </p>
        </section>

        {expiringSoon && (
          <p className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/50 p-3.5 text-body-sm text-on-tertiary-fixed">
            Gallery closes soon — remind guests to download their favourites before access ends.
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-error-container/70 px-3.5 py-2.5 text-body-sm text-on-error-container"
          >
            {error}
          </p>
        )}

        {createdUrl ? (
          <section className="space-y-3 rounded-xl border border-primary-fixed bg-white p-4">
            <h3 className="text-label-lg text-primary">Private gallery link created</h3>
            <p className="rounded-xl bg-tertiary-fixed/40 p-3 text-body-sm text-on-tertiary-fixed">
              Anyone with this link can view published albums. It reveals no guest contacts, private
              schedules, RSVPs, or expenses. Copy it now — it will not be shown again.
            </p>
            <input
              type="text"
              readOnly
              value={createdUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="min-h-11 w-full rounded-xl border border-outline-variant bg-surface-container-low px-3 text-body-sm"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={copyLink}
                className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 text-label-lg text-white hover:bg-primary"
              >
                {copied ? 'Copied!' : 'Copy link'}
              </button>
              <button
                type="button"
                onClick={() => setCreatedUrl('')}
                className="min-h-10 cursor-pointer rounded-xl border border-outline-variant px-4 text-label-lg text-primary hover:bg-surface-container-low"
              >
                Create another
              </button>
            </div>
          </section>
        ) : (
          <form
            onSubmit={handleCreate}
            className="space-y-4 rounded-xl border border-outline-variant bg-white p-4"
          >
            <h3 className="text-label-lg text-primary">Create gallery link</h3>
            <label className="block text-label-md text-on-surface-variant">
              Album scope
              <select
                value={scopeEventId}
                onChange={(e) => setScopeEventId(e.target.value)}
                className="mt-1.5 block min-h-11 w-full rounded-xl border border-outline-variant bg-surface px-3 text-body-md text-on-surface"
              >
                <option value="">All published albums</option>
                {albums.map((album) => (
                  <option key={album.id} value={album.id}>
                    {album.name} only
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-label-md text-on-surface-variant">
              Link expiry date
              <input
                type="date"
                required
                value={expiresOn}
                max={maxDate || undefined}
                onChange={(e) => setExpiresOn(e.target.value)}
                className="mt-1.5 block min-h-11 w-full rounded-xl border border-outline-variant bg-surface px-3 text-body-md text-on-surface"
              />
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 text-body-sm text-on-surface-variant">
              <input
                type="checkbox"
                checked={allowUpload}
                onChange={(e) => setAllowUpload(e.target.checked)}
                className="mt-0.5 size-4 accent-primary-container"
              />
              <span>
                Allow guests to upload photos{' '}
                <strong className="text-primary">(requires family review before publishing)</strong>
              </span>
            </label>

            <button
              type="submit"
              disabled={busy || isExpired}
              className="min-h-11 w-full cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary disabled:opacity-50"
            >
              {busy ? 'Creating…' : 'Generate private link'}
            </button>
          </form>
        )}

        <section className="space-y-3">
          <h3 className="text-label-lg text-primary">Existing share links ({links.length})</h3>
          {links.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant">
              No gallery links created yet. Raw URLs are never stored after creation.
            </p>
          ) : (
            <ul className="space-y-2">
              {links.map((link) => (
                <li
                  key={link.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline-variant bg-white p-3.5"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-primary-fixed/40 px-2.5 py-0.5 text-label-sm text-primary">
                        {link.eventId
                          ? (albumNames.get(link.eventId) ?? 'Single album')
                          : 'All albums'}
                      </span>
                      {link.allowUpload && (
                        <span className="rounded-full bg-secondary-container px-2.5 py-0.5 text-label-sm text-primary">
                          Upload allowed
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-label-sm ${
                          link.active
                            ? 'bg-secondary-container/70 text-primary'
                            : 'bg-surface-container-high text-on-surface-variant'
                        }`}
                      >
                        {link.revokedAt ? 'Revoked' : link.active ? 'Active' : 'Expired'}
                      </span>
                    </div>
                    <p className="text-body-sm text-on-surface-variant">
                      Expires {formatDate(link.expiresAt)}
                    </p>
                  </div>
                  {link.active && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRevoke(link.id)}
                      className="min-h-9 cursor-pointer rounded-lg border border-outline-variant px-3 text-label-sm text-error hover:bg-error-container/50 disabled:opacity-50"
                    >
                      Revoke
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </dialog>
  );
}
