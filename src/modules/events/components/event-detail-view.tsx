'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AvatarBadge } from '@/components/avatar-badge';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { ConfirmRemoveDialog } from '@/modules/events/components/confirm-remove-dialog';
import { EventDrawer, teamCsrfToken } from '@/modules/events/components/event-drawer';
import { EventStatusBadge } from '@/modules/events/components/event-status-badge';
import { formatEventDate, formatEventTime, shortZoneLabel } from '@/modules/events/event-time';
import type { EventDetailData, EventSummary } from '@/modules/events/event.types';

export function EventDetailView({
  fullName,
  userAvatarUrl,
  initialDetail,
}: {
  fullName: string;
  userAvatarUrl?: string | null;
  initialDetail: EventDetailData;
}) {
  const router = useRouter();
  const [detail, setDetail] = useState(initialDetail);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const [busy, setBusy] = useState(false);
  const [togglingTaskId, setTogglingTaskId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const { event, timeZone, rsvpSummary, affectedCount, tasks } = detail;
  const zone = shortZoneLabel(timeZone);
  const coords = event.venue?.point?.coordinates;
  const mapUrl = coords
    ? `https://www.openstreetmap.org/?mlat=${encodeURIComponent(String(coords[1]))}&mlon=${encodeURIComponent(String(coords[0]))}#map=16/${encodeURIComponent(String(coords[1]))}/${encodeURIComponent(String(coords[0]))}`
    : null;

  async function refreshEvent(): Promise<boolean> {
    try {
      const response = await fetch(`/api/v1/events/${event.id}`, { cache: 'no-store' });
      if (!response.ok) {
        setError('Could not refresh event details.');
        return false;
      }
      const payload = (await response.json()) as { data?: EventDetailData };
      if (!payload.data) {
        setError('Could not refresh event details.');
        return false;
      }
      setDetail(payload.data);
      setError('');
      return true;
    } catch {
      setError('Could not refresh event details.');
      return false;
    }
  }

  function handleSaved(updated: EventSummary) {
    setDetail((current) => ({ ...current, event: updated }));
    setFeedback('Event updated.');
    setError('');
  }

  async function handleRemove() {
    if (busy) return;
    setBusy(true);
    setRemoveError('');
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch(`/api/v1/events/${event.id}`, {
        method: 'DELETE',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify({ rev: event.rev }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        const message = payload.error?.message ?? 'Could not remove this event.';
        setRemoveError(message);
        if (response.status === 409) {
          const refreshed = await refreshEvent();
          if (refreshed) {
            setError(message);
            setConfirmDelete(false);
            setRemoveError('');
          }
        }
        return;
      }
      router.push('/events');
      router.refresh();
    } catch {
      setRemoveError('Connection failed while removing the event. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh bg-surface text-on-surface">
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant bg-white px-4 py-4 shadow-sm sm:px-6">
        <div className="flex min-w-0 items-center gap-2 text-body-sm">
          <Link href="/onboarding" className="shrink-0 font-semibold text-primary hover:underline">
            Overview
          </Link>
          <span aria-hidden="true" className="text-outline">
            /
          </span>
          <Link href="/events" className="shrink-0 font-semibold text-primary hover:underline">
            Events
          </Link>
          <span aria-hidden="true" className="text-outline">
            /
          </span>
          <span className="truncate text-on-surface-variant">{event.name}</span>
        </div>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <AvatarBadge
            src={userAvatarUrl}
            alt="My account"
            fallback={fullName.slice(0, 1).toUpperCase()}
            size="sm"
            href="/account"
            title="My account"
          />
          <LogoutButton compact />
        </div>
      </header>

      <main className="mx-auto flex max-w-[1088px] flex-col gap-6 p-5 sm:p-8">
        {feedback && (
          <p
            role="status"
            className="rounded-xl bg-secondary-container/50 px-4 py-3 text-body-sm text-primary"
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

        <section className="rounded-2xl bg-primary-container p-6 text-white shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-headline-lg">{event.name}</h1>
                <EventStatusBadge status={event.status} />
              </div>
              <p className="flex items-center gap-2 text-body-md text-primary-fixed">
                <span aria-hidden="true" className="symbol text-[20px]">
                  calendar_today
                </span>
                {event.localDate ? (
                  <span>
                    {formatEventDate(event.localDate)}
                    {event.localTime
                      ? ` · ${formatEventTime(event.localTime)} ${zone}`
                      : ' · Time not set'}
                  </span>
                ) : (
                  <span>Date to be confirmed</span>
                )}
              </p>
              {event.description && (
                <p className="max-w-2xl text-body-md text-primary-fixed/90">{event.description}</p>
              )}
              <p className="text-body-sm text-primary-fixed-dim">
                Live day status controls belong to Admin Wedding Day Mode.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="min-h-10 cursor-pointer rounded-xl border border-primary-fixed-dim/70 px-4 py-2 text-label-lg text-white hover:bg-primary"
              >
                Edit event
              </button>
              <button
                type="button"
                onClick={() => {
                  setRemoveError('');
                  setConfirmDelete(true);
                }}
                className="min-h-10 cursor-pointer rounded-xl border border-error-container/50 px-4 py-2 text-label-lg text-error-container hover:bg-error/20"
              >
                Remove
              </button>
            </div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-6">
            <section className="rounded-2xl border border-outline-variant bg-white p-6">
              <h2 className="text-title-md text-primary">Venue</h2>
              {event.venue ? (
                <div className="mt-4 space-y-2 text-body-md">
                  {event.venue.name && (
                    <p className="font-semibold text-primary">{event.venue.name}</p>
                  )}
                  {event.venue.address && (
                    <p className="whitespace-pre-line text-on-surface-variant">
                      {event.venue.address}
                    </p>
                  )}
                  {event.venue.landmark && (
                    <p className="text-body-sm text-on-surface-variant">
                      Landmark: {event.venue.landmark}
                    </p>
                  )}
                  {coords ? (
                    <div className="mt-3 rounded-xl border border-outline-variant/70 bg-surface-container-low p-4 text-body-sm">
                      <p className="font-medium text-primary">
                        Pinned coordinates: {coords[1]}, {coords[0]} (lat, lng)
                      </p>
                      <p className="mt-1 text-on-surface-variant">
                        Map preview unavailable here — your address and coordinates are saved.
                      </p>
                      {mapUrl && (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-block text-label-md text-primary-container underline underline-offset-4"
                        >
                          Open pin on OpenStreetMap ↗
                        </a>
                      )}
                    </div>
                  ) : (
                    <p className="pt-2 text-body-sm text-on-surface-variant">
                      No exact coordinates pinned yet.
                    </p>
                  )}
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <p className="text-body-sm text-on-surface-variant">
                    Venue to be decided. You can add the address and landmark whenever ready.
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="cursor-pointer rounded-xl border border-outline-variant px-3.5 py-2 text-label-md text-primary hover:bg-surface-container-low"
                  >
                    Add venue details
                  </button>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-outline-variant bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-title-md text-primary">Related tasks</h2>
                <div className="flex items-center gap-3">
                  <span className="text-label-sm text-on-surface-variant">
                    {tasks.length} linked
                  </span>
                  <Link
                    href={`/tasks?eventId=${event.id}`}
                    className="text-label-md text-primary-container hover:underline"
                  >
                    Manage tasks →
                  </Link>
                </div>
              </div>
              {tasks.length === 0 ? (
                <p className="mt-3 text-body-sm text-on-surface-variant">
                  No tasks linked to this function yet. Add one from Tasks to track preparation for{' '}
                  {event.name}.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-outline-variant/60">
                  {tasks.map((task) => {
                    const done = task.status === 'COMPLETED';
                    const toggling = togglingTaskId === task.id;
                    return (
                      <li key={task.id} className="flex items-center justify-between gap-3 py-2.5">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={done}
                          disabled={toggling}
                          onClick={async () => {
                            if (togglingTaskId) return;
                            setTogglingTaskId(task.id);
                            setError('');
                            try {
                              const csrf = await teamCsrfToken();
                              const response = await fetch(`/api/v1/tasks/${task.id}`, {
                                method: 'PATCH',
                                headers: {
                                  'content-type': 'application/json',
                                  'x-csrf-token': csrf,
                                },
                                body: JSON.stringify({
                                  status: done ? 'PENDING' : 'COMPLETED',
                                }),
                              });
                              if (!response.ok) {
                                setError('Could not update task status.');
                                return;
                              }
                              await refreshEvent();
                            } catch {
                              setError('Connection failed while updating task.');
                            } finally {
                              setTogglingTaskId(null);
                            }
                          }}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left disabled:opacity-60"
                        >
                          <span
                            aria-hidden="true"
                            className={`grid size-5 shrink-0 place-items-center rounded border ${
                              done
                                ? 'border-primary-container bg-primary-container text-white'
                                : 'border-outline bg-white'
                            }`}
                          >
                            {done && <span className="symbol text-[14px]">check</span>}
                          </span>
                          <span
                            className={`truncate ${
                              done ? 'text-on-surface-variant line-through' : 'text-primary'
                            }`}
                          >
                            {task.title}
                          </span>
                        </button>
                        {task.dueOn && (
                          <span className="shrink-0 text-body-sm text-on-surface-variant">
                            {formatEventDate(task.dueOn)}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          <div className="flex flex-col gap-6">
            <section className="rounded-2xl border border-outline-variant bg-white p-6">
              <h2 className="text-title-md text-primary">Invited families</h2>
              <p className="mt-1 text-body-sm text-on-surface-variant">
                Counts households, not individual guests.
              </p>
              <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-secondary-container/40 p-3.5">
                  <p className="font-display text-headline-md text-primary tabular-nums">
                    {rsvpSummary.yes}
                  </p>
                  <p className="text-label-sm text-on-surface-variant">Attending</p>
                </div>
                <div className="rounded-xl bg-surface-container-low p-3.5">
                  <p className="font-display text-headline-md text-primary tabular-nums">
                    {rsvpSummary.no}
                  </p>
                  <p className="text-label-sm text-on-surface-variant">Not attending</p>
                </div>
                <div className="rounded-xl bg-tertiary-fixed/40 p-3.5">
                  <p className="font-display text-headline-md text-primary tabular-nums">
                    {rsvpSummary.pending}
                  </p>
                  <p className="text-label-sm text-on-surface-variant">Awaiting response</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-2">
                <p className="text-body-sm text-on-surface-variant">
                  {event.invitedCount} {event.invitedCount === 1 ? 'family' : 'families'} invited
                </p>
                <Link
                  href="/guests"
                  className="text-label-md text-primary-container hover:underline"
                >
                  Manage guests →
                </Link>
              </div>
            </section>

            <section className="rounded-2xl border border-outline-variant bg-white p-6">
              <h2 className="text-title-md text-primary">Event photo album</h2>
              <p className="mt-2 text-body-sm text-on-surface-variant">
                {event.photoCount === 0
                  ? 'No approved photos in this album yet. Photo uploads and moderation arrive in the Gallery milestone.'
                  : `${event.photoCount} approved photos`}
              </p>
            </section>
          </div>
        </div>
      </main>

      <EventDrawer
        open={editOpen}
        mode="edit"
        event={event}
        affectedCount={affectedCount}
        timeZone={timeZone}
        onClose={() => setEditOpen(false)}
        onSaved={handleSaved}
        onRefreshConflict={refreshEvent}
      />

      <ConfirmRemoveDialog
        eventName={event.name}
        open={confirmDelete}
        busy={busy}
        error={removeError}
        onCancel={() => {
          setConfirmDelete(false);
          setRemoveError('');
        }}
        onConfirm={handleRemove}
      />
    </div>
  );
}
