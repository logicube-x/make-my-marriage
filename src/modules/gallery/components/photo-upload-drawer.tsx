'use client';

import { useEffect, useRef, useState } from 'react';
import {
  MAX_PHOTO_BYTES,
  type AlbumSummary,
  type GalleryServiceResult,
  type PhotoItem,
} from '@/modules/gallery/photo.types';

type UploadQueueItem = {
  uploadId: string;
  file: File;
  previewUrl: string;
  state: 'ready' | 'uploading' | 'done' | 'error';
  progress: number;
  message?: string;
};

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function PhotoUploadDrawer({
  open,
  albums,
  defaultEventId,
  mode,
  storageMode,
  onClose,
  onUploadFile,
  onComplete,
}: {
  open: boolean;
  albums: AlbumSummary[];
  defaultEventId?: string;
  mode: 'TEAM' | 'GUEST';
  storageMode: 's3' | 'mock' | 'unconfigured';
  onClose: () => void;
  onUploadFile: (formData: FormData) => Promise<GalleryServiceResult<PhotoItem>>;
  onComplete?: (uploaded: PhotoItem[]) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [eventId, setEventId] = useState(defaultEventId ?? albums[0]?.id ?? '');
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const queueRef = useRef<UploadQueueItem[]>([]);
  const wasOpenRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState('');

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!wasOpenRef.current) {
        setEventId(defaultEventId ?? albums[0]?.id ?? '');
        for (const item of queueRef.current) {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        }
        setQueue([]);
        setSummary('');
      }
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
    wasOpenRef.current = open;
  }, [open, defaultEventId, albums]);

  // Revoke remaining object URLs only on unmount so earlier batches keep their previews.
  useEffect(() => {
    return () => {
      for (const item of queueRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  function addFiles(files: FileList | File[]) {
    const incoming: UploadQueueItem[] = [];
    for (const file of Array.from(files)) {
      const invalidType = !ALLOWED_TYPES.has(file.type);
      const tooLarge = file.size > MAX_PHOTO_BYTES || file.size === 0;
      incoming.push({
        uploadId: crypto.randomUUID(),
        file,
        previewUrl: invalidType ? '' : URL.createObjectURL(file),
        state: invalidType || tooLarge ? 'error' : 'ready',
        progress: 0,
        ...(invalidType && { message: 'Only JPEG, PNG or WebP images are supported.' }),
        ...(!invalidType && tooLarge && { message: 'File must be between 1 byte and 10 MB.' }),
      });
    }
    setQueue((old) => [...old, ...incoming]);
    setSummary('');
  }

  function removeItem(uploadId: string) {
    setQueue((old) => {
      const target = old.find((item) => item.uploadId === uploadId);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return old.filter((item) => item.uploadId !== uploadId);
    });
  }

  async function uploadItems(targetIds?: Set<string>) {
    if (busy || !eventId || storageMode === 'unconfigured') return;
    const targets = queue.filter((item) =>
      targetIds ? targetIds.has(item.uploadId) : item.state === 'ready' || item.state === 'error',
    );
    const validTargets = targets.filter(
      (item) =>
        ALLOWED_TYPES.has(item.file.type) &&
        item.file.size > 0 &&
        item.file.size <= MAX_PHOTO_BYTES,
    );
    if (!validTargets.length) return;

    setBusy(true);
    setSummary('');
    const uploaded: PhotoItem[] = [];

    for (const item of validTargets) {
      setQueue((old) =>
        old.map((row) =>
          row.uploadId === item.uploadId
            ? { ...row, state: 'uploading', progress: 45, message: '' }
            : row,
        ),
      );
      const formData = new FormData();
      formData.set('eventId', eventId);
      formData.set('uploadId', item.uploadId);
      formData.set('file', item.file);

      try {
        const res = await onUploadFile(formData);
        if (res.ok) {
          uploaded.push(res.data);
          setQueue((old) =>
            old.map((row) =>
              row.uploadId === item.uploadId
                ? {
                    ...row,
                    state: 'done',
                    progress: 100,
                    message:
                      res.data.status === 'PENDING'
                        ? 'Submitted for family approval'
                        : 'Published to album',
                  }
                : row,
            ),
          );
        } else {
          setQueue((old) =>
            old.map((row) =>
              row.uploadId === item.uploadId
                ? { ...row, state: 'error', progress: 0, message: res.message }
                : row,
            ),
          );
        }
      } catch {
        setQueue((old) =>
          old.map((row) =>
            row.uploadId === item.uploadId
              ? {
                  ...row,
                  state: 'error',
                  progress: 0,
                  message: 'Upload interrupted. Click Retry.',
                }
              : row,
          ),
        );
      }
    }

    setBusy(false);
    if (uploaded.length) {
      setSummary(
        mode === 'GUEST'
          ? `${uploaded.length} ${uploaded.length === 1 ? 'photo' : 'photos'} submitted and waiting for family review.`
          : `${uploaded.length} ${uploaded.length === 1 ? 'photo' : 'photos'} published to the album.`,
      );
      onComplete?.(uploaded);
    }
  }

  const readyCount = queue.filter((item) => item.state === 'ready').length;
  const selectedAlbumName = albums.find((a) => a.id === eventId)?.name ?? 'album';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="upload-photos-title"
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
          <p className="text-label-sm tracking-wider text-secondary uppercase">
            {mode === 'GUEST' ? 'Guest contribution' : 'Photo upload'}
          </p>
          <h2 id="upload-photos-title" className="font-display text-headline-md text-primary">
            Upload photos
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
        {storageMode === 'unconfigured' && (
          <p
            role="alert"
            className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/50 p-3.5 text-body-sm text-on-tertiary-fixed"
          >
            Backblaze B2 photo storage is not configured on this environment yet. Uploads will
            activate once storage credentials are added.
          </p>
        )}

        {storageMode === 'mock' && (
          <p className="rounded-xl border border-outline-variant bg-white p-3 text-body-sm text-on-surface-variant">
            Local development mode: photos use temporary in-memory mock storage (metadata &amp;
            decisions save in MongoDB Atlas).
          </p>
        )}

        <label className="block text-label-lg text-primary">
          Uploading to album
          <select
            value={eventId}
            disabled={busy || albums.length <= 1}
            onChange={(e) => setEventId(e.target.value)}
            className="mt-2 block min-h-11 w-full rounded-xl border border-outline-variant bg-white px-3 text-body-md text-on-surface disabled:bg-surface-container-low"
          >
            {albums.map((album) => (
              <option key={album.id} value={album.id}>
                {album.name}
              </option>
            ))}
          </select>
        </label>

        {mode === 'GUEST' && (
          <p className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-3.5 text-body-sm text-on-tertiary-fixed">
            Your photos for <strong>{selectedAlbumName}</strong> will wait for family approval
            before appearing in the shared album. Other guests cannot see pending submissions.
          </p>
        )}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
          }}
          className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
            dragging
              ? 'border-primary-container bg-secondary-container/30'
              : 'border-outline-variant bg-white'
          }`}
        >
          <p className="font-medium text-primary">Drop JPEG, PNG or WebP photos here</p>
          <p className="mt-1 text-body-sm text-on-surface-variant">Up to 10 MB per photo</p>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) addFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={busy || storageMode === 'unconfigured'}
            onClick={() => inputRef.current?.click()}
            className="mt-4 min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-surface-container-low px-4 py-2 text-label-lg text-primary hover:bg-surface-container disabled:opacity-50"
          >
            Choose photos
          </button>
        </div>

        <p className="text-body-sm text-on-surface-variant">
          Location (GPS) metadata is automatically stripped on the server before saving.
        </p>

        {summary && (
          <p
            role="status"
            className="rounded-xl bg-secondary-container/60 px-4 py-3 text-body-sm font-medium text-primary"
          >
            {summary}
          </p>
        )}

        {queue.length > 0 && (
          <ul className="space-y-2.5">
            {queue.map((item) => (
              <li
                key={item.uploadId}
                className="flex items-center gap-3 rounded-xl border border-outline-variant bg-white p-3"
              >
                {item.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="size-12 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-surface-container text-label-sm text-outline">
                    File
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label-lg text-primary">{item.file.name}</p>
                  <p className="text-body-sm text-on-surface-variant">
                    {formatBytes(item.file.size)}
                    {item.message ? ` · ${item.message}` : ''}
                  </p>
                  {item.state === 'uploading' && (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                      <div
                        className="h-full bg-primary-container transition-all"
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {item.state === 'error' &&
                    ALLOWED_TYPES.has(item.file.type) &&
                    item.file.size > 0 &&
                    item.file.size <= MAX_PHOTO_BYTES && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void uploadItems(new Set([item.uploadId]))}
                        className="min-h-9 cursor-pointer rounded-lg border border-outline-variant px-2.5 text-label-sm text-primary hover:bg-surface-container-low"
                      >
                        Retry
                      </button>
                    )}
                  {item.state === 'done' ? (
                    <span className="rounded-full bg-secondary-container px-2.5 py-1 text-label-sm text-primary">
                      Done
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => removeItem(item.uploadId)}
                      className="min-h-9 cursor-pointer rounded-lg px-2 text-label-sm text-error hover:bg-error-container/50"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="sticky bottom-0 flex flex-wrap justify-end gap-3 border-t border-outline-variant bg-white px-5 py-4 sm:px-6">
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="min-h-11 cursor-pointer rounded-xl border border-outline-variant px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-50"
        >
          Close
        </button>
        <button
          type="button"
          disabled={busy || !readyCount || !eventId || storageMode === 'unconfigured'}
          onClick={() => void uploadItems()}
          className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2 text-label-lg text-white hover:bg-primary disabled:opacity-50"
        >
          {busy
            ? 'Uploading…'
            : `Upload ${readyCount || ''} ${readyCount === 1 ? 'photo' : 'photos'}`.trim()}
        </button>
      </div>
    </dialog>
  );
}
