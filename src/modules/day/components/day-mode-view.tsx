'use client';

import Link from 'next/link';
import { AvatarBadge } from '@/components/avatar-badge';
import { LiveStreamIcon } from '@/components/live-stream-icon';
import { useCallback, useEffect, useState } from 'react';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { DayDelayDrawer } from '@/modules/day/components/day-delay-drawer';
import type { DayEventPatchResult, DayScheduleData } from '@/modules/day/day.types';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import { EventStatusBadge } from '@/modules/events/components/event-status-badge';
import { formatEventDate, formatEventTime, shortZoneLabel } from '@/modules/events/event-time';
import type { EventStatus, EventSummary } from '@/modules/events/event.types';

const navItems = [
  { icon: 'dashboard', label: 'Overview', href: '/onboarding' },
  { icon: 'event', label: 'Events', href: '/events' },
  { icon: 'check_circle', label: 'Tasks', href: '/tasks' },
  { icon: 'payments', label: 'Expenses', href: '/expenses' },
  { icon: 'storefront', label: 'Vendors', href: '/vendors' },
  { icon: 'group', label: 'Guest Management', href: '/guests' },
  { icon: 'mail', label: 'Invitations', href: '/invitations' },
  { icon: 'language', label: 'Wedding Website', href: '/website' },
  { icon: 'photo_library', label: 'Photo Gallery', href: '/gallery' },
  { icon: 'live_tv', label: 'Live Streaming', href: '/live-streaming' },
  { icon: 'diversity_3', label: 'Team Members', href: '/team' },
] as const;

const POLL_INTERVAL_MS = 15_000;

function formatClock(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(new Date(iso));
}

function relativeSecondsLabel(updatedAtIso: string, nowMs: number) {
  const diffSec = Math.max(0, Math.floor((nowMs - Date.parse(updatedAtIso)) / 1000));
  if (diffSec < 3) return 'Updated just now';
  if (diffSec < 60) return `Updated ${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  return `Updated ${diffMin}m ago`;
}

function WorkspaceSidebar({
  weddingName,
  weddingDateLabel,
  initials,
  weddingAvatarUrl,
  showDayMode,
}: {
  weddingName: string;
  weddingDateLabel: string;
  initials: string;
  weddingAvatarUrl?: string | null | undefined;
  showDayMode: boolean;
}) {
  return (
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
            className="flex items-center gap-2 rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-low"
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
        {showDayMode && (
          <Link
            href="/day"
            aria-current="page"
            className="flex items-center gap-2 rounded-lg bg-secondary-container p-2 text-primary"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-5 shrink-0 fill-none stroke-current"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            Wedding Day Mode
          </Link>
        )}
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
  );
}

export function DayModeView({
  fullName,
  weddingName,
  weddingDateLabel,
  initials,
  weddingAvatarUrl,
  userAvatarUrl,
  restrictedReason,
  initialData,
}: {
  fullName: string;
  weddingName: string;
  weddingDateLabel: string;
  initials: string;
  weddingAvatarUrl?: string | null | undefined;
  userAvatarUrl?: string | null | undefined;
  restrictedReason: 'ADMIN_ONLY' | 'WEDDING_REQUIRED' | null;
  initialData: DayScheduleData | null;
}) {
  if (restrictedReason === 'ADMIN_ONLY') {
    return (
      <div className="flex min-h-dvh bg-surface text-body-md text-on-surface">
        <WorkspaceSidebar
          weddingName={weddingName}
          weddingDateLabel={weddingDateLabel}
          initials={initials}
          weddingAvatarUrl={weddingAvatarUrl}
          showDayMode={false}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-outline-variant bg-white px-5 py-4 shadow-sm sm:px-6">
            <Link
              href="/onboarding"
              className="text-label-lg text-primary-container hover:underline lg:hidden"
            >
              ← Overview
            </Link>
            <span className="hidden text-headline-sm font-bold tracking-tight lg:block">
              Wedding Day Mode
            </span>
            <div className="ml-auto flex items-center gap-3">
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
          <main className="mx-auto flex w-full max-w-xl flex-1 items-center justify-center p-6">
            <section className="w-full rounded-2xl border border-outline-variant bg-white p-8 text-center shadow-sm">
              <div className="mx-auto grid size-14 place-items-center rounded-full bg-tertiary-fixed/50 text-on-tertiary-fixed">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="size-7 fill-none stroke-current"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                </svg>
              </div>
              <h1 className="mt-5 font-display text-headline-md text-primary sm:text-headline-lg">
                Wedding Day Mode is for Admins
              </h1>
              <p className="mt-3 text-body-md text-on-surface-variant">
                Organisers manage planning, tasks, guests, and expenses. Live status controls and
                day-of delays are reserved for Admins so one coordinator stays in control on the
                day.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  href="/onboarding"
                  className="inline-flex min-h-11 items-center rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary"
                >
                  Back to Overview
                </Link>
                <Link
                  href="/events"
                  className="inline-flex min-h-11 items-center rounded-xl border border-outline-variant bg-white px-5 py-2.5 text-label-lg text-primary hover:bg-surface-container-low"
                >
                  View Events
                </Link>
              </div>
            </section>
          </main>
        </div>
      </div>
    );
  }

  if (restrictedReason === 'WEDDING_REQUIRED' || !initialData) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center p-6 text-center">
        <section className="rounded-2xl border border-outline-variant bg-white p-8 shadow-sm">
          <h1 className="font-display text-headline-md text-primary">Wedding Day Mode</h1>
          <p className="mt-3 text-body-md text-on-surface-variant">
            Complete wedding setup with a verified Admin account to coordinate live events on the
            wedding day.
          </p>
          <Link
            href="/onboarding"
            className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary"
          >
            Back to Overview
          </Link>
        </section>
      </main>
    );
  }

  return (
    <AdminDayModeContent
      fullName={fullName}
      weddingName={weddingName}
      weddingDateLabel={weddingDateLabel}
      initials={initials}
      weddingAvatarUrl={weddingAvatarUrl}
      userAvatarUrl={userAvatarUrl}
      initialData={initialData}
    />
  );
}

function AdminDayModeContent({
  fullName,
  weddingName,
  weddingDateLabel,
  initials,
  weddingAvatarUrl,
  userAvatarUrl,
  initialData,
}: {
  fullName: string;
  weddingName: string;
  weddingDateLabel: string;
  initials: string;
  weddingAvatarUrl?: string | null | undefined;
  userAvatarUrl?: string | null | undefined;
  initialData: DayScheduleData;
}) {
  const [data, setData] = useState<DayScheduleData>(initialData);
  const [selectedDate, setSelectedDate] = useState<string>(initialData.date);
  const [nowMs, setNowMs] = useState<number>(() => Date.parse(initialData.updatedAt));
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [actionError, setActionError] = useState('');
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const [delayTarget, setDelayTarget] = useState<EventSummary | null>(null);
  const [updateBanner, setUpdateBanner] = useState<{
    eventId: string;
    message: string;
    affectedCount: number;
  } | null>(null);

  const zone = shortZoneLabel(data.timeZone);

  const fetchSchedule = useCallback(async (targetDate: string): Promise<boolean> => {
    setRefreshing(true);
    try {
      const response = await fetch(`/api/v1/day?date=${encodeURIComponent(targetDate)}`, {
        cache: 'no-store',
      });
      if (!response.ok) {
        setSyncError('Connection failed while refreshing the schedule.');
        return false;
      }
      const json = (await response.json()) as { data?: DayScheduleData };
      if (!json.data) {
        setSyncError('Could not read the latest schedule.');
        return false;
      }
      setData(json.data);
      setNowMs(Date.now());
      setSyncError('');
      return true;
    } catch {
      setSyncError('Connection failed while refreshing the schedule.');
      return false;
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Refresh the relative "Updated Xs ago" pill every second.
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Poll every 15 seconds only while the tab is visible; refresh on return.
  useEffect(() => {
    let intervalId: number | null = null;

    function startPolling() {
      stopPolling();
      intervalId = window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          void fetchSchedule(selectedDate);
        }
      }, POLL_INTERVAL_MS);
    }

    function stopPolling() {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        void fetchSchedule(selectedDate);
        startPolling();
      } else {
        stopPolling();
      }
    }

    if (document.visibilityState === 'visible') {
      startPolling();
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [selectedDate, fetchSchedule]);

  async function selectDate(nextDate: string) {
    setSelectedDate(nextDate);
    setActionError('');
    setUpdateBanner(null);
    await fetchSchedule(nextDate);
  }

  const dateIndex = data.availableDates.indexOf(selectedDate);
  const prevDate = dateIndex > 0 ? data.availableDates[dateIndex - 1] : null;
  const nextDate =
    dateIndex >= 0 && dateIndex < data.availableDates.length - 1
      ? data.availableDates[dateIndex + 1]
      : null;

  async function handleStatusChange(event: EventSummary, nextStatus: EventStatus) {
    if (statusBusyId) return;
    setStatusBusyId(event.id);
    setActionError('');
    setUpdateBanner(null);
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch(`/api/v1/day/events/${event.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify({ rev: event.rev, status: nextStatus }),
      });
      const json = (await response.json().catch(() => ({}))) as {
        data?: DayEventPatchResult;
        error?: { message?: string };
      };
      if (!response.ok || !json.data) {
        setActionError(json.error?.message ?? 'Could not update event status.');
        if (response.status === 409) {
          await fetchSchedule(selectedDate);
        }
        return;
      }
      const label =
        nextStatus === 'IN_PROGRESS'
          ? 'In progress'
          : nextStatus === 'COMPLETED'
            ? 'Completed'
            : 'Scheduled';
      setUpdateBanner({
        eventId: event.id,
        affectedCount: json.data.affectedCount,
        message: `${event.name} marked ${label}.`,
      });
      await fetchSchedule(selectedDate);
    } catch {
      setActionError('Connection failed while updating status. Please try again.');
    } finally {
      setStatusBusyId(null);
    }
  }

  async function handleDelaySaved(result: DayEventPatchResult) {
    const newTimeLabel = result.event.localTime
      ? `${formatEventTime(result.event.localTime)} ${zone}`
      : formatEventDate(result.event.localDate ?? selectedDate);
    const affectedText =
      result.affectedCount === 1
        ? '1 family affected'
        : `${result.affectedCount} families affected`;
    setUpdateBanner({
      eventId: result.event.id,
      affectedCount: result.affectedCount,
      message: `${result.event.name} updated to ${newTimeLabel} · ${affectedText}.`,
    });
    const targetDate = result.event.localDate ?? selectedDate;
    setData((current) => {
      const updatedEvents =
        targetDate === current.date
          ? current.events
              .map((item) => (item.id === result.event.id ? result.event : item))
              .sort((a, b) => {
                const timeA = a.localTime ?? '99:99';
                const timeB = b.localTime ?? '99:99';
                if (timeA !== timeB) return timeA.localeCompare(timeB);
                return a.id.localeCompare(b.id);
              })
          : current.events.filter((item) => item.id !== result.event.id);
      return {
        ...current,
        events: updatedEvents,
        updatedAt: result.updatedAt,
      };
    });
    setSelectedDate(targetDate);
    await fetchSchedule(targetDate);
  }

  return (
    <div className="flex min-h-dvh bg-surface text-body-md text-on-surface">
      <WorkspaceSidebar
        weddingName={weddingName}
        weddingDateLabel={weddingDateLabel}
        initials={initials}
        weddingAvatarUrl={weddingAvatarUrl}
        showDayMode
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 border-b border-outline-variant bg-white px-4 py-3 shadow-sm sm:px-6">
          <div className="mx-auto flex max-w-[1088px] flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
              <Link
                href="/onboarding"
                className="inline-flex min-h-10 shrink-0 items-center text-label-lg text-primary-container hover:underline lg:hidden"
              >
                ← Overview
              </Link>
              <h1 className="truncate font-display text-headline-md text-primary">
                Wedding Day Mode
              </h1>
              <span className="inline-block rounded-full bg-tertiary-fixed/70 px-2.5 py-0.5 text-label-sm font-semibold text-on-tertiary-fixed">
                ADMIN ONLY
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <span
                role="status"
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary-container/60 px-2.5 py-1 text-label-sm text-primary tabular-nums"
              >
                <span
                  aria-hidden="true"
                  className={`size-2 rounded-full ${syncError ? 'bg-error' : 'bg-primary-container'}`}
                />
                {syncError
                  ? 'Offline'
                  : refreshing
                    ? 'Refreshing…'
                    : relativeSecondsLabel(data.updatedAt, nowMs)}
              </span>
              <button
                type="button"
                onClick={() => void fetchSchedule(selectedDate)}
                disabled={refreshing}
                aria-label="Refresh schedule"
                className="grid size-10 cursor-pointer place-items-center rounded-full border border-outline-variant bg-white text-primary hover:bg-surface-container-low disabled:opacity-50"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className={`size-5 fill-none stroke-current ${refreshing ? 'animate-spin' : ''}`}
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                  <path d="M21 3v6h-6" />
                </svg>
              </button>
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
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[1088px] flex-1 flex-col gap-5 p-4 pb-10 sm:p-6 lg:p-8">
          {/* Date switcher */}
          <section
            aria-label="Schedule date"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-outline-variant bg-white p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              {prevDate && (
                <button
                  type="button"
                  onClick={() => void selectDate(prevDate)}
                  className="inline-flex min-h-10 cursor-pointer items-center rounded-xl border border-outline-variant px-3 text-label-md text-primary hover:bg-surface-container-low"
                >
                  ← {formatEventDate(prevDate)}
                </button>
              )}
              <div className="px-1">
                <p className="font-semibold text-primary">
                  {formatEventDate(selectedDate)}
                  {selectedDate === data.today
                    ? data.weddingDate === data.today
                      ? ' · Wedding today'
                      : ' · Today'
                    : data.weddingDate && selectedDate === data.weddingDate
                      ? ' · Wedding day'
                      : ''}
                </p>
                <p className="text-body-sm text-on-surface-variant">Times shown in {zone}</p>
              </div>
              {nextDate && (
                <button
                  type="button"
                  onClick={() => void selectDate(nextDate)}
                  className="inline-flex min-h-10 cursor-pointer items-center rounded-xl border border-outline-variant px-3 text-label-md text-primary hover:bg-surface-container-low"
                >
                  {formatEventDate(nextDate)} →
                </button>
              )}
            </div>

            {data.availableDates.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {data.availableDates.map((dateStr) => {
                  const active = dateStr === selectedDate;
                  return (
                    <button
                      key={dateStr}
                      type="button"
                      aria-pressed={active}
                      onClick={() => void selectDate(dateStr)}
                      className={`min-h-10 cursor-pointer rounded-full px-3.5 text-label-md tabular-nums ${
                        active
                          ? 'bg-primary-container text-white'
                          : 'border border-outline-variant bg-white text-on-surface-variant hover:bg-surface-container-low'
                      }`}
                    >
                      {formatEventDate(dateStr)}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Hero summary strip */}
          <section
            aria-label="Day status summary"
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-primary-container px-5 py-4 text-white shadow-sm sm:px-6"
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-white/15 px-3 py-1 text-label-md tabular-nums">
                {data.counts.scheduled} Scheduled
              </span>
              <span className="rounded-full bg-secondary-container px-3 py-1 text-label-md font-semibold text-primary tabular-nums">
                {data.counts.inProgress} In progress
              </span>
              <span className="rounded-full bg-white/15 px-3 py-1 text-label-md tabular-nums">
                {data.counts.completed} Completed
              </span>
            </div>
            <p className="text-body-sm text-primary-fixed-dim">
              {data.counts.total === 1 ? '1 function' : `${data.counts.total} functions`} on this
              date
            </p>
          </section>

          {/* Connection failure banner (keeps last schedule visible) */}
          {syncError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/30 bg-error-container/70 px-4 py-3 text-body-sm text-on-error-container"
            >
              <span>
                Couldn’t refresh schedule. Showing data from{' '}
                {formatClock(data.updatedAt, data.timeZone)} {zone}.
              </span>
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void fetchSchedule(selectedDate)}
                className="min-h-10 cursor-pointer rounded-xl bg-white px-4 py-1.5 text-label-md font-semibold text-primary hover:bg-surface-container-low disabled:opacity-50"
              >
                Retry
              </button>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="rounded-xl border border-error/30 bg-error-container/70 px-4 py-3 text-body-sm text-on-error-container"
            >
              {actionError}
            </div>
          )}

          {updateBanner && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-fixed bg-secondary-container/60 px-4 py-3 text-body-sm text-primary"
            >
              <span className="font-medium">{updateBanner.message}</span>
              {updateBanner.affectedCount > 0 && (
                <div className="flex flex-wrap items-center gap-4">
                  <Link
                    href={`/invitations?purpose=UPDATE&eventId=${encodeURIComponent(updateBanner.eventId)}`}
                    className="text-label-md font-semibold text-primary underline underline-offset-4"
                  >
                    Email update →
                  </Link>
                  <Link
                    href={`/guests?eventId=${encodeURIComponent(updateBanner.eventId)}`}
                    className="text-label-md text-primary-container hover:underline"
                  >
                    View affected families →
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* Event cards */}
          {data.events.length === 0 ? (
            <section className="rounded-2xl border border-outline-variant bg-white p-8 text-center">
              <h2 className="font-display text-headline-md text-primary">
                No functions scheduled on {formatEventDate(selectedDate)}
              </h2>
              <p className="mt-2 text-body-md text-on-surface-variant">
                {data.availableDates.length > 0
                  ? 'Select one of your wedding dates above to coordinate live status and delays.'
                  : 'Add dates to your wedding functions in Events so they appear here.'}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                {data.availableDates.length > 0 && data.availableDates[0] && (
                  <button
                    type="button"
                    onClick={() => {
                      const first = data.availableDates[0];
                      if (first) void selectDate(first);
                    }}
                    className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary"
                  >
                    Go to {formatEventDate(data.availableDates[0])}
                  </button>
                )}
                <Link
                  href="/events"
                  className="inline-flex min-h-11 items-center rounded-xl border border-outline-variant bg-white px-5 py-2.5 text-label-lg text-primary hover:bg-surface-container-low"
                >
                  Manage Events
                </Link>
              </div>
            </section>
          ) : (
            <ul className="flex flex-col gap-4">
              {data.events.map((event) => {
                const busy = statusBusyId === event.id;
                return (
                  <li
                    key={event.id}
                    className="rounded-2xl border border-outline-variant bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h2 className="font-display text-headline-md text-primary">
                            {event.name}
                          </h2>
                          <EventStatusBadge status={event.status} />
                        </div>
                        <p className="mt-1.5 text-body-md font-medium text-on-surface tabular-nums">
                          {event.localTime
                            ? `${formatEventTime(event.localTime)} ${zone}`
                            : 'Time to be confirmed'}
                        </p>
                        {(event.venue?.name || event.venue?.landmark) && (
                          <p className="mt-1 text-body-sm text-on-surface-variant">
                            {[event.venue.name, event.venue.landmark].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                      <Link
                        href={`/events/${event.id}`}
                        className="text-label-md text-primary-container hover:underline"
                      >
                        Event details →
                      </Link>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-outline-variant/50 pt-3 text-body-sm text-on-surface-variant tabular-nums">
                      <span>
                        {event.attendingCount}{' '}
                        {event.attendingCount === 1 ? 'family attending' : 'families attending'}
                      </span>
                      <span>{event.awaitingCount} awaiting</span>
                      {event.pendingTaskCount > 0 && (
                        <span>
                          {event.pendingTaskCount} open{' '}
                          {event.pendingTaskCount === 1 ? 'task' : 'tasks'}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2.5">
                      {event.status === 'SCHEDULED' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleStatusChange(event, 'IN_PROGRESS')}
                          className="min-h-11 flex-1 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary disabled:opacity-60 sm:flex-none"
                        >
                          {busy ? 'Updating…' : 'Start event'}
                        </button>
                      )}
                      {event.status === 'IN_PROGRESS' && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleStatusChange(event, 'COMPLETED')}
                            className="min-h-11 flex-1 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary disabled:opacity-60 sm:flex-none"
                          >
                            {busy ? 'Updating…' : 'Mark completed'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleStatusChange(event, 'SCHEDULED')}
                            className="min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-white px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-60"
                          >
                            Back to scheduled
                          </button>
                        </>
                      )}
                      {event.status === 'COMPLETED' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleStatusChange(event, 'IN_PROGRESS')}
                          className="min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-white px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-60"
                        >
                          {busy ? 'Updating…' : 'Reopen event'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDelayTarget(event)}
                        className="min-h-11 flex-1 cursor-pointer rounded-xl border border-outline-variant bg-white px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-60 sm:flex-none"
                      >
                        Delay / change time
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="mt-auto pt-2 text-center text-body-sm text-on-surface-variant">
            Auto-refreshes every 15s while open. Pauses automatically in the background.
          </p>
        </main>
      </div>

      <DayDelayDrawer
        open={Boolean(delayTarget)}
        event={delayTarget}
        timeZone={data.timeZone}
        onClose={() => setDelayTarget(null)}
        onSaved={(result) => void handleDelaySaved(result)}
        onConflictRefresh={() => fetchSchedule(selectedDate)}
      />
    </div>
  );
}
