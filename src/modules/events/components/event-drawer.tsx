'use client';

import { useEffect, useRef, useState } from 'react';
import { shortZoneLabel } from '@/modules/events/event-time';
import type { EventSummary, EventVenue } from '@/modules/events/event.types';

export async function teamCsrfToken() {
  const response = await fetch('/api/v1/auth/csrf?scope=TEAM', { cache: 'no-store' });
  if (!response.ok) throw new Error('Could not verify your session.');
  const payload = (await response.json()) as { data?: { token?: string } };
  if (!payload.data?.token) throw new Error('Could not verify your session.');
  return payload.data.token;
}

type EventDrawerProps = {
  open: boolean;
  mode: 'create' | 'edit';
  event?: EventSummary | undefined;
  focusDate?: boolean | undefined;
  affectedCount?: number | undefined;
  timeZone: string;
  onClose: () => void;
  onSaved: (event: EventSummary) => void;
  onRefreshConflict?: (() => Promise<boolean>) | undefined;
};

type FormError = {
  message: string;
  conflict?: boolean;
  field?: string;
};

function initialVenue(venue?: EventVenue) {
  return {
    name: venue?.name ?? '',
    address: venue?.address ?? '',
    landmark: venue?.landmark ?? '',
    lat: venue?.point ? String(venue.point.coordinates[1]) : '',
    lng: venue?.point ? String(venue.point.coordinates[0]) : '',
  };
}

export function EventDrawer({
  open,
  mode,
  event,
  focusDate = false,
  affectedCount = 0,
  timeZone,
  onClose,
  onSaved,
  onRefreshConflict,
}: EventDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(event?.name ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [localDate, setLocalDate] = useState(event?.localDate ?? '');
  const [undecided, setUndecided] = useState(!event?.localDate);
  const [localTime, setLocalTime] = useState(event?.localTime ?? '');
  const [venue, setVenue] = useState(() => initialVenue(event?.venue));
  const [showCoords, setShowCoords] = useState(Boolean(event?.venue?.point));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<FormError | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setName(event?.name ?? '');
      setDescription(event?.description ?? '');
      setLocalDate(event?.localDate ?? '');
      setUndecided(mode === 'edit' ? !event?.localDate && !focusDate : false);
      setLocalTime(event?.localTime ?? '');
      setVenue(initialVenue(event?.venue));
      setShowCoords(Boolean(event?.venue?.point));
      setError(null);
      if (!dialog.open) dialog.showModal();
      window.setTimeout(() => {
        if (focusDate && dateRef.current) dateRef.current.focus();
        else nameRef.current?.focus();
      }, 0);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, mode, event, focusDate]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError({ message: 'Enter a function name.', field: 'name' });
      nameRef.current?.focus();
      return;
    }

    if (!undecided && localTime && !localDate) {
      setError({ message: 'Choose a date before setting a start time.', field: 'localTime' });
      dateRef.current?.focus();
      return;
    }

    const latText = venue.lat.trim();
    const lngText = venue.lng.trim();
    let point: { type: 'Point'; coordinates: [number, number] } | undefined;

    if (latText || lngText) {
      if (!latText || !lngText) {
        setError({
          message: 'Enter both latitude and longitude, or leave both blank.',
          field: 'coords',
        });
        return;
      }
      const lat = Number(latText);
      const lng = Number(lngText);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        setError({ message: 'Latitude must be between -90 and 90.', field: 'coords' });
        return;
      }
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
        setError({ message: 'Longitude must be between -180 and 180.', field: 'coords' });
        return;
      }
      point = { type: 'Point', coordinates: [lng, lat] };
    }

    const venuePayload: EventVenue = {};
    if (venue.name.trim()) venuePayload.name = venue.name.trim();
    if (venue.address.trim()) venuePayload.address = venue.address.trim();
    if (venue.landmark.trim()) venuePayload.landmark = venue.landmark.trim();
    if (point) venuePayload.point = point;

    const existingPlaceId = mode === 'edit' ? event?.venue?.placeId : undefined;
    const editVenuePayload =
      Object.keys(venuePayload).length || existingPlaceId
        ? {
            name: venue.name.trim() || null,
            address: venue.address.trim() || null,
            landmark: venue.landmark.trim() || null,
            point: point ?? null,
            ...(existingPlaceId && { placeId: existingPlaceId }),
          }
        : null;

    setSaving(true);
    try {
      const csrf = await teamCsrfToken();
      const isEdit = mode === 'edit' && event;
      const body = isEdit
        ? {
            rev: event.rev,
            name: trimmedName,
            description: description.trim() || null,
            localDate: undecided ? null : localDate || null,
            localTime: undecided ? null : localTime || null,
            venue: editVenuePayload,
          }
        : {
            name: trimmedName,
            ...(description.trim() && { description: description.trim() }),
            ...(!undecided && localDate && { localDate }),
            ...(!undecided && localTime && { localTime }),
            ...(Object.keys(venuePayload).length && { venue: venuePayload }),
          };

      const response = await fetch(isEdit ? `/api/v1/events/${event.id}` : '/api/v1/events', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify(body),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        data?: { event?: EventSummary };
        error?: { code?: string; message?: string };
      };

      if (!response.ok) {
        setError({
          message: payload.error?.message ?? 'Could not save the event. Please try again.',
          conflict: response.status === 409 || payload.error?.code === 'REV_CONFLICT',
        });
        return;
      }

      if (!payload.data?.event) {
        setError({ message: 'Saved response was incomplete. Refresh to confirm.' });
        return;
      }

      onSaved(payload.data.event);
      onClose();
    } catch {
      setError({ message: 'Connection failed. Your changes are still here — please try again.' });
    } finally {
      setSaving(false);
    }
  }

  const zoneBadge = shortZoneLabel(timeZone);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="event-drawer-title"
      onCancel={(e) => {
        if (saving) e.preventDefault();
        else onClose();
      }}
      onClose={onClose}
      className="fixed inset-0 m-auto max-h-[92dvh] w-[min(36rem,calc(100%-1.5rem))] overflow-y-auto rounded-2xl border border-outline-variant bg-surface p-0 text-on-surface shadow-dashboard backdrop:bg-primary/40 sm:mr-0 sm:ml-auto sm:h-dvh sm:max-h-dvh sm:w-[min(34rem,100%)] sm:rounded-r-none"
    >
      <div className="flex min-h-full flex-col">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-outline-variant bg-white px-5 py-4 sm:px-6">
          <div>
            <p className="text-label-sm tracking-wider text-secondary uppercase">
              {mode === 'edit' ? 'Edit function' : 'New function'}
            </p>
            <h2 id="event-drawer-title" className="font-display text-headline-md text-primary">
              {mode === 'edit' ? event?.name || 'Edit event' : 'Create event'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="grid size-10 cursor-pointer place-items-center rounded-xl border border-outline-variant text-on-surface-variant hover:bg-surface-container-low disabled:opacity-50"
          >
            <span aria-hidden="true" className="symbol text-[20px]">
              close
            </span>
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
          {affectedCount > 0 && mode === 'edit' && (
            <div
              role="note"
              className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-3.5 text-body-sm text-on-tertiary-fixed"
            >
              <strong>
                {affectedCount} invited {affectedCount === 1 ? 'family has' : 'families have'}{' '}
                received this event.
              </strong>{' '}
              Saving updates the schedule immediately — review affected families to share a
              correction email.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-error/30 bg-error-container/60 p-3.5 text-body-sm text-on-error-container"
            >
              <p>{error.message}</p>
              {error.conflict && onRefreshConflict && (
                <button
                  type="button"
                  onClick={async () => {
                    const refreshed = await onRefreshConflict();
                    if (refreshed) {
                      onClose();
                    } else {
                      setError({
                        message:
                          'Could not refresh the latest event. Your changes are still here — please try again.',
                        conflict: true,
                      });
                    }
                  }}
                  className="mt-2 cursor-pointer text-label-lg underline underline-offset-4"
                >
                  Refresh event
                </button>
              )}
            </div>
          )}

          <fieldset disabled={saving} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg text-primary">
                Function name <span className="text-error">*</span>
              </span>
              <input
                ref={nameRef}
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mehendi, Sangeet, Reception"
                className="min-h-11 rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md outline-none focus:border-primary-container"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg text-primary">Description</span>
              <textarea
                rows={3}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Dress code, arrival note, or ceremony details"
                className="rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md outline-none focus:border-primary-container"
              />
            </label>

            <div className="rounded-xl border border-outline-variant bg-white p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-label-lg text-primary">Schedule</h3>
                <span className="rounded-full bg-secondary-container/60 px-2.5 py-0.5 text-label-sm text-primary">
                  {zoneBadge} · {timeZone}
                </span>
              </div>

              <label className="mb-3 flex cursor-pointer items-center gap-2.5 text-body-sm text-on-surface-variant">
                <input
                  type="checkbox"
                  checked={undecided}
                  onChange={(e) => setUndecided(e.target.checked)}
                  className="size-4 accent-primary-container"
                />
                Date not decided yet
              </label>

              {!undecided && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-label-md text-on-surface-variant">Date</span>
                    <input
                      ref={dateRef}
                      type="date"
                      value={localDate}
                      onChange={(e) => setLocalDate(e.target.value)}
                      className="min-h-11 rounded-xl border border-outline-variant bg-white px-3 py-2 text-body-md outline-none focus:border-primary-container"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-label-md text-on-surface-variant">Start time</span>
                    <input
                      type="time"
                      value={localTime}
                      onChange={(e) => setLocalTime(e.target.value)}
                      className="min-h-11 rounded-xl border border-outline-variant bg-white px-3 py-2 text-body-md outline-none focus:border-primary-container"
                    />
                  </label>
                </div>
              )}
              {mode === 'edit' && (
                <p className="mt-3 text-body-sm text-on-surface-variant">
                  Live status changes happen in Wedding Day Mode (Admin only).
                </p>
              )}
            </div>

            <div className="rounded-xl border border-outline-variant bg-white p-4">
              <h3 className="mb-3 text-label-lg text-primary">Venue details</h3>
              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface-variant">Venue name</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={venue.name}
                    onChange={(e) => setVenue({ ...venue, name: e.target.value })}
                    placeholder="e.g. Rajwada Banquet Hall"
                    className="min-h-11 rounded-xl border border-outline-variant bg-white px-3 py-2 text-body-md outline-none focus:border-primary-container"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface-variant">Street address</span>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={venue.address}
                    onChange={(e) => setVenue({ ...venue, address: e.target.value })}
                    placeholder="Full address guests can follow"
                    className="rounded-xl border border-outline-variant bg-white px-3 py-2 text-body-md outline-none focus:border-primary-container"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-on-surface-variant">Landmark</span>
                  <input
                    type="text"
                    maxLength={160}
                    value={venue.landmark}
                    onChange={(e) => setVenue({ ...venue, landmark: e.target.value })}
                    placeholder="e.g. Opposite City Garden Gate 2"
                    className="min-h-11 rounded-xl border border-outline-variant bg-white px-3 py-2 text-body-md outline-none focus:border-primary-container"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setShowCoords(!showCoords)}
                  aria-expanded={showCoords}
                  className="mt-1 flex w-fit cursor-pointer items-center gap-1.5 text-label-md text-primary-container hover:underline"
                >
                  <span aria-hidden="true" className="symbol text-[18px]">
                    pin_drop
                  </span>
                  {showCoords ? 'Hide exact coordinates' : 'Pin exact coordinates (optional)'}
                </button>

                {showCoords && (
                  <div className="rounded-xl bg-surface-container-low p-3.5">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-label-sm text-on-surface-variant">
                          Latitude (-90 to 90)
                        </span>
                        <input
                          type="number"
                          step="any"
                          min={-90}
                          max={90}
                          value={venue.lat}
                          onChange={(e) => setVenue({ ...venue, lat: e.target.value })}
                          placeholder="23.0225"
                          className="min-h-10 rounded-xl border border-outline-variant bg-white px-3 py-1.5 text-body-sm tabular-nums outline-none focus:border-primary-container"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-label-sm text-on-surface-variant">
                          Longitude (-180 to 180)
                        </span>
                        <input
                          type="number"
                          step="any"
                          min={-180}
                          max={180}
                          value={venue.lng}
                          onChange={(e) => setVenue({ ...venue, lng: e.target.value })}
                          placeholder="72.5714"
                          className="min-h-10 rounded-xl border border-outline-variant bg-white px-3 py-1.5 text-body-sm tabular-nums outline-none focus:border-primary-container"
                        />
                      </label>
                    </div>
                    <p className="mt-2 text-body-sm text-on-surface-variant">
                      Stored as GeoJSON [longitude, latitude]. Your typed address stays usable even
                      if a map preview fails.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </fieldset>

          <div className="mt-auto flex flex-wrap justify-end gap-3 border-t border-outline-variant pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-white px-5 py-2.5 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save event'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
