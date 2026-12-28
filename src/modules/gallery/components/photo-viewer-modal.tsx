'use client';

import { useEffect, useRef } from 'react';
import type { PhotoWithPreview } from '@/modules/gallery/gallery.actions';

export function PhotoViewerModal({
  photos,
  index,
  albumName,
  canRemove = false,
  onClose,
  onChangeIndex,
  onDownload,
  onRemove,
}: {
  photos: PhotoWithPreview[];
  index: number | null;
  albumName: string;
  canRemove?: boolean;
  onClose: () => void;
  onChangeIndex: (next: number) => void;
  onDownload: (photo: PhotoWithPreview) => void;
  onRemove?: (photo: PhotoWithPreview) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const touchStartX = useRef<number | null>(null);
  const photo = index !== null ? photos[index] : undefined;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (photo) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [photo]);

  useEffect(() => {
    if (index === null) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'ArrowLeft' && index! > 0) onChangeIndex(index! - 1);
      if (e.key === 'ArrowRight' && index! < photos.length - 1) onChangeIndex(index! + 1);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [index, photos.length, onChangeIndex]);

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null || index === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 48) return;
    if (delta < 0 && index < photos.length - 1) onChangeIndex(index + 1);
    if (delta > 0 && index > 0) onChangeIndex(index - 1);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label={albumName ? `${albumName} photo viewer` : 'Photo viewer'}
      onCancel={onClose}
      onClose={() => {
        if (photo) onClose();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-dvh w-screen max-w-none flex-col bg-primary/95 p-0 text-white open:flex backdrop:bg-primary/95"
    >
      {photo && index !== null && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2.5">
              <span className="rounded-full bg-white/15 px-3 py-1 text-label-md">{albumName}</span>
              <span className="text-body-sm text-white/80 tabular-nums">
                {index + 1} of {photos.length}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onDownload(photo)}
                className="min-h-10 cursor-pointer rounded-xl bg-white/15 px-3.5 text-label-md text-white hover:bg-white/25"
              >
                Download
              </button>
              {canRemove && onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(photo)}
                  className="min-h-10 cursor-pointer rounded-xl bg-error/85 px-3.5 text-label-md text-white hover:bg-error"
                >
                  Remove
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close viewer"
                className="grid size-10 cursor-pointer place-items-center rounded-xl bg-white/15 text-white hover:bg-white/25"
              >
                <span aria-hidden="true" className="symbol text-[20px]">
                  close
                </span>
              </button>
            </div>
          </div>

          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="relative flex min-h-0 flex-1 items-center justify-center p-4 sm:p-8"
          >
            {index > 0 && (
              <button
                type="button"
                aria-label="Previous photo"
                onClick={() => onChangeIndex(index - 1)}
                className="absolute left-3 z-10 hidden size-12 cursor-pointer place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:grid"
              >
                ←
              </button>
            )}

            {photo.displayUrl || photo.thumbUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photo.displayUrl ?? photo.thumbUrl}
                alt={`${albumName} photo ${index + 1}`}
                className="max-h-full max-w-full rounded-xl object-contain shadow-dashboard"
              />
            ) : (
              <div className="grid h-64 w-80 place-items-center rounded-xl bg-white/10 text-body-sm text-white/70">
                Preview unavailable
              </div>
            )}

            {index < photos.length - 1 && (
              <button
                type="button"
                aria-label="Next photo"
                onClick={() => onChangeIndex(index + 1)}
                className="absolute right-3 z-10 hidden size-12 cursor-pointer place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:grid"
              >
                →
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3 text-body-sm text-white/75 sm:px-6">
            <span>
              {photo.width && photo.height
                ? `${photo.width} × ${photo.height} px`
                : 'Wedding photo'}
              {photo.bytes ? ` · ${(photo.bytes / 1024).toFixed(0)} KB` : ''}
            </span>
            <span className="sm:hidden">Swipe left or right to browse</span>
          </div>
        </>
      )}
    </dialog>
  );
}
