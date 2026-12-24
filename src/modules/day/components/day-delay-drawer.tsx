'use client';

import { useEffect, useRef, useState } from 'react';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import { formatEventDate, formatEventTime, shortZoneLabel } from '@/modules/events/event-time';
import type { EventSummary } from '@/modules/events/event.types';
import type { DayEventPatchResult } from '@/modules/day/day.types';

export function DayDelayDrawer({
  open,
  event,
  timeZone,
  onClose,
  onSaved,
  onConflictRefresh,
}: {
  open: boolean;
  event: EventSummary | null;
  timeZone: string;
  onClose: () => void;
  onSaved: (result: DayEventPatchResult) => void;
  onConflictRefresh: () => Promise<boolean>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const timeInputRef = useRef<HTMLInputElement>(null);

  const [localTime, setLocalTime] = useState('');
  const [localDate, setLocalDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && event) {
      setLocalTime(event.localTime ?? '');
      setLocalDate(event.localDate ?? '');
      setBusy(false);
      setConflict(false);
      setError('');
      if (!dialog.open) dialog.showModal();
      queueMicrotask(() => timeInputRef.current?.focus());
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, event]);

  const zone = shortZoneLabel(timeZone);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!event || busy) return;

    if (!localTime.trim()) {
      setError('Choose a start time before publishing.');
      timeInputRef.current?.focus();
      return;
    }

    const payload: Record<string, unknown> = { rev: event.rev };
    if (localTime !== (event.localTime ?? '')) payload.localTime = localTime;
    if (localDate && localDate !== (event.localDate ?? '')) payload.localDate = localDate;

    if (Object.keys(payload).length === 1) {
      setError('Pick a new time or date before publishing.');
      return;
    }

    setBusy(true);
    setError('');
    setConflict(false);
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch(`/api/v1/day/events/${event.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify(payload),
      });
      const json = (await response.json().catch(() => ({}))) as {
        data?: DayEventPatchResult;
        error?: { code?: string; message?: string };
      };
      if (!response.ok || !json.data) {
        if (response.status === 409) {
          setConflict(true);
        }
        setError(json.error?.message ?? 'Could not update the schedule.');
        return;
      }
      onSaved(json.data);
      onClose();
    } catch {
      setError('Connection failed while updating the schedule. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRefreshConflict() {
    if (busy) return;
    setBusy(true);
    const refreshed = await onConflictRefresh();
    setBusy(false);
    if (refreshed) {
      onClose();
    } else {
      setError('Could not refresh the latest schedule. Check your connection and try again.');
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="day-delay-title"
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else onClose();
      }}
      onClose={() => {
        if (open && !busy) onClose();
      }}
      className="fixed inset-y-0 right-0 m-0 ml-auto h-dvh max-h-dvh w-full max-w-md flex-col border-l border-outline-variant bg-surface p-0 text-on-surface shadow-dashboard open:flex backdrop:bg-primary/40"
    >
      <div className="flex items-start justify-between gap-4 border-b border-outline-variant bg-white px-6 py-5">
        <div className="min-w-0">
          <p className="text-label-sm font-semibold tracking-wider text-primary-container uppercase">
            Live schedule update
          </p>
          <h2 id="day-delay-title" className="mt-1 font-display text-headline-md text-primary">
            Delay / change time
          </h2>
          {event && (
            <p className="mt-0.5 truncate text-body-sm text-on-surface-variant">
              {event.name}
              {event.localDate ? ` — ${formatEventDate(event.localDate)}` : ''}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close drawer"
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-on-surface-variant hover:bg-surface-container-low disabled:opacity-50"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-5 fill-none stroke-current"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <form
        noValidate
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-6"
      >
        {event && (
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-outline-variant bg-white p-4">
            <div>
              <p className="text-label-sm text-on-surface-variant">Current time</p>
              <p className="mt-1 font-semibold text-primary tabular-nums">
                {event.localTime ? `${formatEventTime(event.localTime)} ${zone}` : 'No time set'}
              </p>
            </div>
            <div>
              <p className="text-label-sm text-on-surface-variant">New time</p>
              <p className="mt-1 font-semibold text-primary-container tabular-nums">
                {localTime ? `${formatEventTime(localTime)} ${zone}` : '—'}
              </p>
            </div>
          </div>
        )}

        <div>
          <label htmlFor="day-new-time" className="block text-label-lg text-primary">
            New start time ({zone})
          </label>
          <input
            ref={timeInputRef}
            id="day-new-time"
            type="time"
            value={localTime}
            disabled={busy}
            onChange={(e) => {
              setLocalTime(e.target.value);
              setError('');
            }}
            className="mt-2 min-h-11 w-full rounded-xl border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none disabled:opacity-60"
          />
        </div>

        <div>
          <label htmlFor="day-new-date" className="block text-label-lg text-primary">
            Date (if moved past midnight)
          </label>
          <input
            id="day-new-date"
            type="date"
            value={localDate}
            disabled={busy}
            onChange={(e) => {
              setLocalDate(e.target.value);
              setError('');
            }}
            className="mt-2 min-h-11 w-full rounded-xl border border-outline-variant bg-white px-3.5 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none disabled:opacity-60"
          />
        </div>

        {event && (
          <div className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-4 text-body-sm text-on-tertiary-fixed">
            <p className="font-semibold">
              {event.invitedCount === 1
                ? '1 invited household will see the updated time immediately on its invitation link.'
                : `${event.invitedCount} invited households will see the updated time immediately on their invitation links.`}
            </p>
            <p className="mt-1.5">
              Existing RSVPs and other functions stay unchanged. Email announcements will be
              available once email delivery is connected.
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-error/30 bg-error-container/70 p-4 text-body-sm text-on-error-container"
          >
            <p>{error}</p>
            {conflict && (
              <button
                type="button"
                disabled={busy}
                onClick={handleRefreshConflict}
                className="mt-3 min-h-10 cursor-pointer rounded-xl bg-white px-3.5 py-1.5 text-label-md font-semibold text-primary hover:bg-surface-container-low disabled:opacity-50"
              >
                Refresh to see latest
              </button>
            )}
          </div>
        )}

        <div className="mt-auto flex flex-wrap justify-end gap-3 border-t border-outline-variant pt-5">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-white px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2 text-label-lg text-white hover:bg-primary disabled:opacity-60"
          >
            {busy ? 'Publishing…' : 'Publish new time'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
