'use client';

import Link from 'next/link';
import { AdminDayModeLink } from '@/components/admin-day-mode-link';
import { AvatarBadge } from '@/components/avatar-badge';
import { LiveStreamIcon } from '@/components/live-stream-icon';
import { useState } from 'react';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { ConfirmRemoveDialog } from '@/modules/events/components/confirm-remove-dialog';
import { EventDrawer, teamCsrfToken } from '@/modules/events/components/event-drawer';
import { EventStatusBadge } from '@/modules/events/components/event-status-badge';
import { formatEventDate, formatEventTime, shortZoneLabel } from '@/modules/events/event-time';
import type { EventListData, EventSummary } from '@/modules/events/event.types';

const navItems = [
  { icon: 'dashboard', label: 'Overview', href: '/onboarding', active: false },
  { icon: 'event', label: 'Events', href: '/events', active: true },
  { icon: 'check_circle', label: 'Tasks', href: '/tasks', active: false },
  { icon: 'payments', label: 'Expenses', href: '/expenses', active: false },
  { icon: 'storefront', label: 'Vendors', href: '/vendors', active: false },
  { icon: 'group', label: 'Guest Management', href: '/guests', active: false },
  { icon: 'mail', label: 'Invitations', href: '/invitations', active: false },
  { icon: 'language', label: 'Wedding Website', href: '/website', active: false },
  { icon: 'photo_library', label: 'Photo Gallery', href: '/gallery', active: false },
  { icon: 'live_tv', label: 'Live Streaming', href: '/live-streaming', active: false },
  { icon: 'diversity_3', label: 'Team Members', href: '/team', active: false },
] as const;

function sortEvents(items: EventSummary[]): {
  dated: EventSummary[];
  undated: EventSummary[];
  total: number;
} {
  const dated = items
    .filter((item) => Boolean(item.localDate))
    .sort((a, b) => {
      const dateCmp = (a.localDate ?? '').localeCompare(b.localDate ?? '');
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = (a.localTime ?? '99:99').localeCompare(b.localTime ?? '99:99');
      if (timeCmp !== 0) return timeCmp;
      return a.id.localeCompare(b.id);
    });
  const undated = items.filter((item) => !item.localDate);
  return { dated, undated, total: dated.length + undated.length };
}

function EventCard({
  event,
  timeZone,
  onEdit,
  onRemove,
}: {
  event: EventSummary;
  timeZone: string;
  onEdit: (event: EventSummary, focusDate?: boolean) => void;
  onRemove: (event: EventSummary) => void;
}) {
  const zone = shortZoneLabel(timeZone);
  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-outline-variant bg-white p-5 shadow-ambient transition-colors hover:border-primary-fixed-dim sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={`/events/${event.id}`}
            className="font-display text-headline-md text-primary hover:underline"
          >
            {event.name}
          </Link>
          {event.localDate || event.status !== 'SCHEDULED' ? (
            <EventStatusBadge status={event.status} />
          ) : null}
          {!event.localDate && (
            <span className="rounded-full bg-tertiary-fixed/60 px-2.5 py-0.5 text-label-sm text-on-tertiary-fixed">
              Date to be confirmed
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-body-sm text-on-surface-variant">
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="symbol text-[18px]">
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
              <span>Date not decided yet</span>
            )}
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="symbol text-[18px]">
              location_on
            </span>
            <span className="truncate">{event.venue?.name || 'Venue to be decided'}</span>
          </span>
        </div>

        <p className="text-body-sm text-on-surface-variant">
          Tasks: {event.pendingTaskCount} pending · Families: {event.attendingCount} attending ·{' '}
          {event.awaitingCount} awaiting
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
        {!event.localDate ? (
          <button
            type="button"
            onClick={() => onEdit(event, true)}
            className="min-h-10 cursor-pointer rounded-xl border border-primary-container px-3.5 py-2 text-label-md text-primary-container hover:bg-primary-fixed/30"
          >
            Add date
          </button>
        ) : null}
        <Link
          href={`/events/${event.id}`}
          className="inline-flex min-h-10 items-center rounded-xl bg-primary-container px-4 py-2 text-label-md text-white hover:bg-primary"
        >
          Open event
        </Link>
        <button
          type="button"
          onClick={() => onEdit(event)}
          className="min-h-10 cursor-pointer rounded-xl border border-outline-variant px-3 py-2 text-label-md text-primary hover:bg-surface-container-low"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={() => onRemove(event)}
          className="min-h-10 cursor-pointer rounded-xl px-3 py-2 text-label-md text-error hover:bg-error-container/50"
        >
          Remove
        </button>
      </div>
    </article>
  );
}

export function EventsView({
  fullName,
  weddingName,
  weddingDateLabel,
  initials,
  weddingAvatarUrl,
  userAvatarUrl,
  initialData,
  localOnly,
  showDayMode = false,
}: {
  fullName: string;
  weddingName: string;
  weddingDateLabel: string;
  initials: string;
  weddingAvatarUrl?: string | null;
  userAvatarUrl?: string | null;
  initialData: EventListData;
  localOnly: boolean;
  showDayMode?: boolean;
}) {
  const [events, setEvents] = useState<EventSummary[]>([
    ...initialData.dated,
    ...initialData.undated,
  ]);
  const [timeZone, setTimeZone] = useState(initialData.timeZone);
  const [drawer, setDrawer] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    event?: EventSummary | undefined;
    focusDate?: boolean | undefined;
  }>({ open: false, mode: 'create' });
  const [removing, setRemoving] = useState<EventSummary | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const [feedback, setFeedback] = useState<string>('');
  const [pageError, setPageError] = useState<string>('');

  const sorted = sortEvents(events);

  async function refreshList(): Promise<boolean> {
    try {
      const response = await fetch('/api/v1/events', { cache: 'no-store' });
      if (!response.ok) {
        setPageError('Could not refresh the latest events. Please reload.');
        return false;
      }
      const payload = (await response.json()) as { data?: EventListData };
      if (!payload.data) {
        setPageError('Could not refresh the latest events. Please reload.');
        return false;
      }
      setEvents([...payload.data.dated, ...payload.data.undated]);
      setTimeZone(payload.data.timeZone);
      setPageError('');
      return true;
    } catch {
      setPageError('Could not refresh the latest events. Please reload.');
      return false;
    }
  }

  function handleSaved(saved: EventSummary) {
    setEvents((current) => {
      const exists = current.some((item) => item.id === saved.id);
      if (exists) return current.map((item) => (item.id === saved.id ? saved : item));
      return [...current, saved];
    });
    setFeedback(`Saved "${saved.name}".`);
    setPageError('');
  }

  async function confirmRemove() {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    setRemoveError('');
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch(`/api/v1/events/${removing.id}`, {
        method: 'DELETE',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify({ rev: removing.rev }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        const message = payload.error?.message ?? 'Could not remove the event.';
        setRemoveError(message);
        if (response.status === 409) {
          const refreshed = await refreshList();
          if (refreshed) {
            setPageError(message);
            setRemoving(null);
            setRemoveError('');
          }
        }
        return;
      }
      const removedName = removing.name;
      setEvents((current) => current.filter((item) => item.id !== removing.id));
      setRemoving(null);
      setRemoveError('');
      setFeedback(`Removed "${removedName}".`);
    } catch {
      setRemoveError('Connection failed while removing the event. Please try again.');
    } finally {
      setRemoveBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh bg-surface text-on-surface">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 overflow-y-auto border-r border-outline-variant bg-white p-4 lg:flex">
        <div className="flex items-center gap-2 p-1">
          <AvatarBadge
            src={weddingAvatarUrl}
            alt={weddingName}
            fallback={initials}
            href="/account"
            title="Change wedding photo"
          />
          <div className="min-w-0">
            <p className="truncate font-display text-headline-md text-primary">{weddingName}</p>
            <p className="text-body-sm text-on-surface-variant">{weddingDateLabel}</p>
          </div>
        </div>
        <nav
          aria-label="Wedding workspace"
          className="flex flex-1 flex-col justify-between gap-1 text-label-lg"
        >
          {navItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              className="flex items-center gap-2 rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-low aria-[current=page]:bg-secondary-container aria-[current=page]:text-primary"
            >
              {item.icon === 'live_tv' ? (
                <LiveStreamIcon />
              ) : (
                <span aria-hidden="true" className="symbol text-[21px]">
                  {item.icon}
                </span>
              )}
              {item.label}
            </Link>
          ))}
          {showDayMode && <AdminDayModeLink />}
          <Link
            href="/#faqs"
            className="flex items-center gap-2 rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
          >
            <span aria-hidden="true" className="symbol text-[21px]">
              help
            </span>
            Help &amp; Support
          </Link>
        </nav>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant bg-white px-4 py-4 shadow-sm sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/onboarding"
              className="inline-flex min-h-10 items-center rounded-xl border border-outline-variant px-2.5 text-label-md text-primary hover:bg-surface-container-low lg:hidden"
            >
              ← Overview
            </Link>
            <h1 className="text-headline-sm font-bold tracking-tight">Events</h1>
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {!localOnly && (
              <button
                type="button"
                onClick={() => setDrawer({ open: true, mode: 'create' })}
                className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary"
              >
                + <span className="max-[420px]:sr-only">Create event</span>
              </button>
            )}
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
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-headline-lg text-primary">Wedding functions</h2>
              <p className="mt-1 text-body-md text-on-surface-variant">
                Manage your schedule, venues, and function details in {timeZone}.
              </p>
            </div>
            {!localOnly && (
              <div className="flex flex-wrap gap-2 text-label-md">
                <span className="rounded-full border border-outline-variant bg-white px-3 py-1 text-primary">
                  {sorted.total} total
                </span>
                <span className="rounded-full bg-secondary-container/70 px-3 py-1 text-primary">
                  {sorted.dated.length} scheduled
                </span>
                <span className="rounded-full bg-tertiary-fixed/60 px-3 py-1 text-on-tertiary-fixed">
                  {sorted.undated.length} date to be confirmed
                </span>
              </div>
            )}
          </div>

          {localOnly && (
            <div
              role="note"
              className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-4 text-body-sm text-on-tertiary-fixed"
            >
              You are signed in with a local auto-login draft account. Create and edit individual
              wedding events using a verified account with a saved wedding workspace.
            </div>
          )}

          {feedback && (
            <p
              role="status"
              className="rounded-xl bg-secondary-container/50 px-4 py-3 text-body-sm text-primary"
            >
              {feedback}
            </p>
          )}
          {pageError && (
            <p
              role="alert"
              className="rounded-xl bg-error-container/70 px-4 py-3 text-body-sm text-on-error-container"
            >
              {pageError}
            </p>
          )}

          {!localOnly &&
            (sorted.total === 0 ? (
              <section className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-outline-variant bg-white p-10 text-center">
                <span className="grid size-14 place-items-center rounded-full bg-surface-container-low text-primary">
                  <span aria-hidden="true" className="symbol text-[28px]">
                    event
                  </span>
                </span>
                <h3 className="font-display text-headline-md text-primary">
                  No events planned yet
                </h3>
                <p className="max-w-md text-body-md text-on-surface-variant">
                  Add your first function — even without a confirmed date or venue. You can fill in
                  details whenever you are ready.
                </p>
                <button
                  type="button"
                  onClick={() => setDrawer({ open: true, mode: 'create' })}
                  className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary"
                >
                  + Create your first event
                </button>
              </section>
            ) : (
              <>
                <section aria-labelledby="scheduled-events-heading" className="space-y-3">
                  <h3 id="scheduled-events-heading" className="text-title-md text-primary">
                    Scheduled functions
                  </h3>
                  {sorted.dated.length === 0 ? (
                    <p className="rounded-xl border border-outline-variant bg-white p-5 text-body-sm text-on-surface-variant">
                      No dated functions yet. Add a date to any function below to see it in timeline
                      order.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {sorted.dated.map((item) => (
                        <EventCard
                          key={item.id}
                          event={item}
                          timeZone={timeZone}
                          onEdit={(ev, focusDate) =>
                            setDrawer({ open: true, mode: 'edit', event: ev, focusDate })
                          }
                          onRemove={(ev) => {
                            setRemoveError('');
                            setRemoving(ev);
                          }}
                        />
                      ))}
                    </div>
                  )}
                </section>

                <section aria-labelledby="undated-events-heading" className="space-y-3">
                  <h3 id="undated-events-heading" className="text-title-md text-primary">
                    Date to be confirmed
                  </h3>
                  {sorted.undated.length === 0 ? (
                    <p className="rounded-xl border border-outline-variant bg-white p-5 text-body-sm text-on-surface-variant">
                      Every function has a scheduled date.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {sorted.undated.map((item) => (
                        <EventCard
                          key={item.id}
                          event={item}
                          timeZone={timeZone}
                          onEdit={(ev, focusDate) =>
                            setDrawer({ open: true, mode: 'edit', event: ev, focusDate })
                          }
                          onRemove={(ev) => {
                            setRemoveError('');
                            setRemoving(ev);
                          }}
                        />
                      ))}
                    </div>
                  )}
                </section>
              </>
            ))}
        </main>
      </div>

      {!localOnly && (
        <EventDrawer
          open={drawer.open}
          mode={drawer.mode}
          event={drawer.event}
          focusDate={drawer.focusDate}
          timeZone={timeZone}
          onClose={() => setDrawer((prev) => ({ ...prev, open: false }))}
          onSaved={handleSaved}
          onRefreshConflict={refreshList}
        />
      )}

      <ConfirmRemoveDialog
        eventName={removing?.name ?? 'this event'}
        open={Boolean(removing)}
        busy={removeBusy}
        error={removeError}
        onCancel={() => {
          setRemoving(null);
          setRemoveError('');
        }}
        onConfirm={confirmRemove}
      />
    </div>
  );
}
