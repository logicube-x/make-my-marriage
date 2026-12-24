'use client';

import { useEffect, useRef } from 'react';

export function ConfirmRemoveDialog({
  eventName,
  open,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  eventName: string;
  open: boolean;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      cancelRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="confirm-remove-title"
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else onCancel();
      }}
      onClose={() => {
        if (!busy && open) onCancel();
      }}
      className="fixed inset-0 m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl border border-outline-variant bg-white p-6 text-on-surface shadow-dashboard backdrop:bg-primary/40"
    >
      <h2 id="confirm-remove-title" className="font-display text-headline-md text-primary">
        Remove {eventName}?
      </h2>
      <p className="mt-2 text-body-md text-on-surface-variant">
        This hides the event from planning and blocks new replies. Other functions stay intact.
      </p>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-error/30 bg-error-container/60 p-3 text-body-sm text-on-error-container"
        >
          {error}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <button
          ref={cancelRef}
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="min-h-10 cursor-pointer rounded-xl border border-outline-variant px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className="min-h-10 cursor-pointer rounded-xl bg-error px-4 py-2 text-label-lg text-white disabled:opacity-60"
        >
          {busy ? 'Removing…' : 'Remove event'}
        </button>
      </div>
    </dialog>
  );
}
