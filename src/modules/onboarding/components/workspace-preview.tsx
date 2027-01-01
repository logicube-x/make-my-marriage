import Link from 'next/link';
import { AvatarBadge } from '@/components/avatar-badge';
import { LiveStreamIcon } from '@/components/live-stream-icon';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { formatEventDate, formatEventTime, shortZoneLabel } from '@/modules/events/event-time';
import type { EventSummary } from '@/modules/events/event.types';
import type { TaskAlertsData } from '@/modules/tasks/task.types';
import { useMemo, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Details, Tradition, SavedWork } from '@/modules/onboarding/onboarding.types';
import { weddingCountdown } from '@/modules/onboarding/wedding-countdown';
import { WeddingDetails } from '@/modules/onboarding/components/wedding-details';

const dueDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });

const navigation = [
  ['dashboard', 'Overview'],
  ['event', 'Events'],
  ['check_circle', 'Tasks'],
  ['payments', 'Expenses'],
  ['storefront', 'Vendors'],
  ['group', 'Guest Management'],
  ['mail', 'Invitations'],
  ['language', 'Wedding Website'],
  ['photo_library', 'Photo Gallery'],
  ['stream', 'Live Streaming'],
  ['diversity_3', 'Team Members'],
] as const;

const emptyCards = [
  ['event', 'No events planned yet.', 'Create your first event', '/events'],
  ['check_circle', 'Your checklist starts here.', 'Add task', '/tasks'],
  ['group', 'Bring your guests together.', 'Add guest family', '/guests'],
  ['photo_library', 'Your wedding memories will appear here.', 'Upload photos', null],
] as const;

const upcoming = [
  ['Create your first event', 'Create event', '/events'],
  ['Invite a family member', 'Invite member', '/team'],
  ['Add your first guest family', 'Add guest', '/guests'],
] as const;

function Icon({ name }: { name: string }) {
  if (name === 'stream') {
    return <LiveStreamIcon />;
  }
  if (name === 'schedule') {
    return (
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
    );
  }
  return (
    <span aria-hidden="true" className="symbol text-[21px]">
      {name}
    </span>
  );
}

function currentMinute() {
  return Math.floor(Date.now() / 60_000) * 60_000;
}

function subscribeToClock(interval: number, refresh: () => void) {
  let timer: number;
  function schedule() {
    window.clearTimeout(timer);
    timer = window.setTimeout(schedule, interval - (Date.now() % interval));
    refresh();
  }
  schedule();
  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('pageshow', schedule);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', schedule);
    window.removeEventListener('pageshow', schedule);
  };
}

const minuteClock = subscribeToClock.bind(null, 60_000);
const secondClock = subscribeToClock.bind(null, 1000);
function currentSecond() {
  return Math.floor(Date.now() / 1000) * 1000;
}

function WeddingTimer({ details, initialTime }: { details: Details; initialTime: number }) {
  const calculate = useMemo(() => weddingCountdown(details), [details]);
  const now = useSyncExternalStore(secondClock, currentSecond, () => initialTime);
  const remaining = calculate(now);
  if (typeof remaining === 'string')
    return (
      <span role="status" className="font-display text-headline-md lg:text-headline-lg">
        {remaining}
      </span>
    );
  return (
    <div
      role="timer"
      aria-label="Time until wedding"
      className="flex w-full items-start justify-between rounded-xl bg-white/10 py-3 text-center sm:w-auto sm:gap-1 sm:px-3 lg:gap-2 lg:bg-transparent lg:p-0"
    >
      {Object.entries(remaining).map(([label, value], index) => (
        <div
          key={label}
          className="relative flex flex-1 flex-col items-center gap-1 px-1 sm:min-w-16 lg:min-w-20"
        >
          {index > 0 && (
            <span
              aria-hidden="true"
              className="absolute left-0 -translate-x-1/2 text-2xl leading-9 text-primary-fixed-dim sm:leading-[48px] lg:-left-1 lg:leading-[60px]"
            >
              :
            </span>
          )}
          <span className="font-display text-4xl leading-none tabular-nums sm:text-5xl lg:text-6xl">
            {String(value).padStart(2, '0')}
          </span>
          <span className="text-label-sm text-primary-fixed sm:text-label-md">{label}</span>
        </div>
      ))}
    </div>
  );
}

export function WorkspacePreview({
  fullName,
  weddingAvatarUrl,
  userAvatarUrl,
  initialTime,
  details,
  tradition,
  work,
  upcomingEvents,
  alerts,
  teamRole,
  onEdit,
  onSaveDetails,
  saving,
  error,
  clearError,
}: {
  fullName: string;
  weddingAvatarUrl?: string | null | undefined;
  userAvatarUrl?: string | null | undefined;
  initialTime: number;
  details: Details;
  tradition: Tradition | null;
  work: SavedWork | undefined;
  upcomingEvents?: { events: EventSummary[]; timeZone: string } | null | undefined;
  alerts?: TaskAlertsData | null | undefined;
  teamRole?: 'ORGANISER' | 'ADMIN' | null | undefined;
  onEdit: (step: 2 | 3) => void;
  onSaveDetails: (details: Details, close: () => void) => void;
  saving: boolean;
  error: string;
  clearError: () => void;
}) {
  const [showChecklist, setShowChecklist] = useState(true);
  const [editor, setEditor] = useState<'date' | 'details' | null>(null);
  const [draft, setDraft] = useState(details);
  const dialog = useRef<HTMLDialogElement>(null);
  function editDetails(mode: 'date' | 'details') {
    setDraft(details);
    setEditor(mode);
  }
  useEffect(() => {
    if (editor) dialog.current?.showModal();
  }, [editor]);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  const names = [details.bride.trim(), details.groom.trim()].filter(Boolean);
  const now = useSyncExternalStore(minuteClock, currentMinute, () => initialTime);

  const date =
    details.date && !details.undecided
      ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' }).format(
          new Date(details.date + 'T00:00:00Z'),
        )
      : '';
  const hasDetails = Boolean(names.length || date);
  const hasEvents = Boolean(work?.functions.length);
  const completed = Number(hasDetails) + Number(Boolean(tradition)) + Number(hasEvents);
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: details.timeZone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(now),
  );
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const wedding = names.join(' & ') || 'Your wedding';

  return (
    <div className="flex min-h-dvh text-body-md">
      {editor && (
        <dialog
          ref={dialog}
          aria-labelledby="edit-details-heading"
          onCancel={(event) => {
            if (saving) event.preventDefault();
          }}
          onClose={() => {
            clearError();
            setEditor(null);
          }}
          className="fixed inset-0 m-auto max-h-[90dvh] w-[min(32rem,calc(100%-2rem))] rounded-2xl bg-surface p-5 text-on-surface shadow-dashboard backdrop:bg-primary/40 sm:p-8"
        >
          <h2 id="edit-details-heading" className="mb-6 font-display text-headline-md text-primary">
            {editor === 'date'
              ? date
                ? 'Edit wedding date'
                : 'Set wedding date'
              : 'Wedding details'}
          </h2>
          <fieldset disabled={saving} aria-busy={saving} className="min-w-0">
            <WeddingDetails
              dateOnly={editor === 'date'}
              details={draft}
              savedDetails={details}
              onChange={setDraft}
              onBack={() => dialog.current?.close()}
              onSubmit={() => onSaveDetails(draft, () => dialog.current?.close())}
            />
            {saving && (
              <p role="status" className="mt-3">
                Saving changes…
              </p>
            )}
            {error && (
              <p role="alert" className="mt-3 text-error">
                {error}
              </p>
            )}
          </fieldset>
        </dialog>
      )}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 overflow-y-auto border-r border-outline-variant bg-white p-4 lg:flex">
        <div className="flex items-center gap-2 p-1">
          <AvatarBadge
            src={weddingAvatarUrl}
            alt={wedding}
            fallback={names.map((name) => name[0]).join('&') || '♡'}
            href="/account"
            title="Change wedding photo"
          />
          <div className="min-w-0">
            <p className="truncate font-display text-headline-md text-primary">{wedding}</p>
            <p className="text-body-sm text-on-surface-variant">{date || 'Date not decided yet'}</p>
          </div>
        </div>
        <nav
          aria-label="Wedding workspace"
          className="flex flex-1 flex-col justify-between gap-1 text-label-lg"
        >
          {navigation.map(([icon, label], index) =>
            label === 'Events' ||
            label === 'Tasks' ||
            label === 'Expenses' ||
            label === 'Vendors' ||
            label === 'Guest Management' ||
            label === 'Invitations' ||
            label === 'Wedding Website' ||
            label === 'Photo Gallery' ||
            label === 'Live Streaming' ||
            label === 'Team Members' ? (
              <Link
                key={label}
                href={
                  label === 'Events'
                    ? '/events'
                    : label === 'Tasks'
                      ? '/tasks'
                      : label === 'Expenses'
                        ? '/expenses'
                        : label === 'Vendors'
                          ? '/vendors'
                          : label === 'Guest Management'
                            ? '/guests'
                            : label === 'Invitations'
                              ? '/invitations'
                              : label === 'Wedding Website'
                                ? '/website'
                                : label === 'Photo Gallery'
                                  ? '/gallery'
                                  : label === 'Live Streaming'
                                    ? '/live-streaming'
                                    : '/team'
                }
                className="flex items-center gap-2 rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-low"
              >
                <Icon name={icon} /> {label}
              </Link>
            ) : (
              <div
                key={label}
                aria-current={index === 0 ? 'page' : undefined}
                className="flex items-center gap-2 rounded-lg p-2 text-on-surface-variant aria-[current=page]:bg-secondary-container aria-[current=page]:text-primary"
              >
                <Icon name={icon} /> {label}
              </div>
            ),
          )}
          {teamRole === 'ADMIN' && (
            <Link
              href="/day"
              className="flex items-center gap-2 rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-low"
            >
              <Icon name="schedule" /> Wedding Day Mode
            </Link>
          )}
          <button
            type="button"
            onClick={() => editDetails('details')}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-low"
          >
            <Icon name="settings" /> Wedding Settings
          </button>
          <Link
            href="/#faqs"
            className="flex items-center gap-2 rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
          >
            <Icon name="help" /> Help &amp; Support
          </Link>
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 max-[420px]:px-3 border-b border-outline-variant bg-white px-5 py-4 shadow-sm sm:px-6">
          <h1
            ref={heading}
            tabIndex={-1}
            className="text-headline-sm font-bold tracking-tight outline-none"
          >
            Overview
          </h1>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              aria-label="Quick add"
              popoverTarget="quick-add"
              className="cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary"
            >
              +<span className="max-[420px]:sr-only"> Quick add</span>
            </button>
            <div
              id="quick-add"
              popover="auto"
              className="fixed inset-auto top-16 right-5 w-56 rounded-xl border border-outline-variant bg-white p-2 text-label-lg text-primary shadow-dashboard"
            >
              <button
                type="button"
                popoverTarget="quick-add"
                popoverTargetAction="hide"
                onClick={() => editDetails('details')}
                className="block w-full cursor-pointer rounded-lg p-3 text-left hover:bg-primary-fixed/40"
              >
                Wedding details
              </button>
              <button
                type="button"
                onClick={() => onEdit(3)}
                className="block w-full cursor-pointer rounded-lg p-3 text-left hover:bg-primary-fixed/40"
              >
                Planning template
              </button>
              <Link
                href="/events"
                className="block w-full rounded-lg p-3 text-left hover:bg-primary-fixed/40"
              >
                Manage events
              </Link>
              <Link
                href="/tasks"
                className="block w-full rounded-lg p-3 text-left hover:bg-primary-fixed/40"
              >
                Manage tasks
              </Link>
            </div>
            <button
              type="button"
              aria-label="Notifications"
              popoverTarget="notifications"
              className="hidden size-9 cursor-pointer place-items-center rounded-full hover:bg-surface-container-low sm:grid"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-6 fill-none stroke-current"
                strokeWidth="1.5"
              >
                <path d="M5 11a7 7 0 0 1 14 0v4l2 3H3l2-3zm5 9a2 2 0 0 0 4 0M12 2v2" />
              </svg>
            </button>
            <p
              id="notifications"
              popover="auto"
              className="fixed inset-auto top-16 right-5 rounded-xl border border-outline-variant bg-white p-5 text-body-md shadow-dashboard"
            >
              No notifications yet.
            </p>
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="min-w-0 font-display text-headline-md break-words">
              {greeting}, {fullName.split(' ')[0]}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link
                href="/events"
                className="text-label-lg text-primary-container underline underline-offset-4 lg:hidden"
              >
                Events
              </Link>
              <Link
                href="/tasks"
                className="text-label-lg text-primary-container underline underline-offset-4 lg:hidden"
              >
                Tasks
              </Link>
              <Link
                href="/expenses"
                className="text-label-lg text-primary-container underline underline-offset-4 lg:hidden"
              >
                Expenses
              </Link>
              <Link
                href="/vendors"
                className="text-label-lg text-primary-container underline underline-offset-4 lg:hidden"
              >
                Vendors
              </Link>
              <Link
                href="/guests"
                className="text-label-lg text-primary-container underline underline-offset-4 lg:hidden"
              >
                Guests
              </Link>
              <Link
                href="/invitations"
                className="text-label-lg text-primary-container underline underline-offset-4 lg:hidden"
              >
                Invitations
              </Link>
              <Link
                href="/website"
                className="text-label-lg text-primary-container underline underline-offset-4 lg:hidden"
              >
                Website
              </Link>
              <Link
                href="/live-streaming"
                className="text-label-lg text-primary-container underline underline-offset-4 lg:hidden"
              >
                Live
              </Link>
              <Link
                href="/team"
                className="text-label-lg text-primary-container underline underline-offset-4 lg:hidden"
              >
                Team
              </Link>
              {teamRole === 'ADMIN' && (
                <Link
                  href="/day"
                  className="text-label-lg text-primary-container underline underline-offset-4 lg:hidden"
                >
                  Day Mode
                </Link>
              )}
              <button
                type="button"
                onClick={() => onEdit(2)}
                className="cursor-pointer text-label-lg text-primary-container underline underline-offset-4"
              >
                Edit setup
              </button>
            </div>
          </div>
          <section
            aria-label="Wedding countdown"
            className="flex flex-wrap items-start justify-between gap-4 rounded-xl bg-primary-container p-5 text-white shadow-sm sm:items-center sm:p-6 lg:min-h-[180px] lg:rounded-[20px] lg:px-8"
          >
            <div className="min-w-0 flex-[1_1_8rem]">
              <p className="mb-2 w-fit rounded-full bg-secondary px-2.5 py-1 text-label-sm sm:bg-transparent sm:p-0 sm:tracking-widest sm:text-primary-fixed-dim sm:uppercase">
                Wedding countdown
              </p>
              <h2 className="font-display text-headline-lg-mobile break-words sm:text-headline-md lg:text-headline-lg">
                {wedding}
              </h2>
              <p className="mt-1 flex items-center gap-1.5 text-body-sm text-primary-fixed sm:text-body-md">
                <Icon name="calendar_today" />
                {date ? <time dateTime={details.date}>{date}</time> : 'Date to be confirmed'}
              </p>
              <button
                type="button"
                className="mt-3 min-h-10 cursor-pointer rounded-lg border border-primary-fixed-dim/60 px-3.5 py-1.5 text-label-md hover:bg-primary"
                onClick={() => editDetails('date')}
              >
                {date ? 'Edit wedding date' : 'Set wedding date'}
              </button>
            </div>
            {date && <WeddingTimer details={details} initialTime={initialTime} />}
          </section>
          <p className="text-body-sm text-on-surface-variant">
            <strong>Wedding setup saved.</strong> You can return to this dashboard from My account.
          </p>
          {upcomingEvents && (
            <section
              aria-labelledby="upcoming-events-heading"
              className="rounded-xl border border-outline-variant bg-white p-5 shadow-sm sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="upcoming-events-heading" className="text-title-md text-primary">
                  Upcoming events
                </h2>
                <Link
                  href="/events"
                  className="text-label-lg text-primary-container hover:underline"
                >
                  Manage events →
                </Link>
              </div>
              {upcomingEvents.events.length === 0 ? (
                <p className="mt-3 text-body-sm text-on-surface-variant">
                  No dated events scheduled yet. Add dates in Events to see what comes next.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-outline-variant/60">
                  {upcomingEvents.events.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={`/events/${item.id}`}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 hover:bg-surface-container-low/60"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-primary">{item.name}</p>
                          <p className="text-body-sm text-on-surface-variant">
                            {item.venue?.name || 'Venue to be decided'}
                          </p>
                        </div>
                        {item.localDate && (
                          <span className="text-body-sm text-on-surface-variant tabular-nums">
                            {formatEventDate(item.localDate)}
                            {item.localTime
                              ? ` · ${formatEventTime(item.localTime)} ${shortZoneLabel(upcomingEvents.timeZone)}`
                              : ''}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {alerts && (
            <section
              aria-labelledby="important-alerts-heading"
              className="rounded-xl border border-outline-variant bg-white p-5 shadow-sm sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 id="important-alerts-heading" className="text-title-md text-primary">
                    Important alerts
                  </h2>
                  {alerts.overdueTasks.length > 0 && (
                    <span className="rounded-full bg-error-container px-2.5 py-0.5 text-label-sm text-on-error-container">
                      {alerts.overdueTasks.length} overdue
                    </span>
                  )}
                </div>
                <Link
                  href="/tasks?status=PENDING"
                  className="text-label-lg text-primary-container hover:underline"
                >
                  Open tasks →
                </Link>
              </div>
              {alerts.overdueTasks.length === 0 ? (
                <p className="mt-3 text-body-sm text-on-surface-variant">
                  All clear — no overdue tasks right now.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-outline-variant/60">
                  {alerts.overdueTasks.slice(0, 5).map((task) => (
                    <li key={task.id}>
                      <Link
                        href={task.eventId ? `/events/${task.eventId}` : '/tasks?status=PENDING'}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 hover:bg-surface-container-low/60"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-primary">{task.title}</p>
                          <p className="text-body-sm text-on-surface-variant">
                            {task.eventName ? `${task.eventName} · Overdue task` : 'Overdue task'}
                          </p>
                        </div>
                        <span className="rounded-full bg-error-container px-2.5 py-0.5 text-label-sm text-on-error-container tabular-nums">
                          Due {formatEventDate(task.dueOn)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {work && (
            <details className="rounded-xl border border-outline-variant bg-white p-5 text-body-md">
              <summary className="cursor-pointer text-label-lg text-primary">
                Saved plan · {work.functions.length}{' '}
                {work.functions.length === 1 ? 'function' : 'functions'} · {work.tasks.length} tasks
              </summary>
              <div className="mt-4 border-t border-outline-variant/50 pt-4">
                <h3 className="text-label-lg">Functions</h3>
                {work.functions.length ? (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {work.functions.map((name, index) => (
                      <li
                        className="max-w-full rounded-xl bg-primary-fixed/40 px-3 py-1.5 text-body-sm text-primary [overflow-wrap:anywhere]"
                        key={index}
                      >
                        {name}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-body-sm text-on-surface-variant">No functions selected</p>
                )}
                {work.tasks.length > 0 && (
                  <>
                    <h3 className="mt-5 text-label-lg">Planning checklist</h3>
                    <ul className="divide-y divide-outline-variant/50">
                      {work.tasks.map((task, index) => (
                        <li
                          key={index}
                          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5"
                        >
                          <span>{task.title}</span>
                          {task.dueOn && (
                            <time
                              className="text-body-sm text-on-surface-variant"
                              dateTime={task.dueOn}
                            >
                              Due {dueDate.format(new Date(task.dueOn + 'T00:00:00Z'))}
                            </time>
                          )}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </details>
          )}
          {!showChecklist && (
            <button
              type="button"
              onClick={() => setShowChecklist(true)}
              className="cursor-pointer self-start text-label-lg text-primary hover:underline"
            >
              Show setup checklist
            </button>
          )}
          {showChecklist && (
            <section className="rounded-xl border border-outline-variant bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-headline-sm">Let’s start planning your wedding.</h2>
                  <p className="mt-1 text-on-surface-variant">
                    Start with what you know. You can fill in the rest whenever you’re ready.
                  </p>
                </div>
                <button
                  type="button"
                  className="cursor-pointer rounded-lg px-2 py-1 text-label-lg text-on-surface-variant hover:bg-surface-container-low"
                  onClick={() => setShowChecklist(false)}
                >
                  Skip for now
                </button>
              </div>
              <p className="mt-6 text-label-md text-primary">{completed} of 5 completed</p>
              <div className="mt-1 mb-6 h-2 overflow-hidden rounded-full bg-surface-container-high">
                <div
                  className="h-full rounded-full bg-primary-container"
                  style={{ width: completed * 20 + '%' }}
                />
              </div>
              <ul className="divide-y divide-outline-variant border-t border-outline-variant">
                {(
                  [
                    [
                      'Add your wedding details',
                      hasDetails ? 'Edit wedding details' : 'Add details',
                      hasDetails,
                      2,
                    ],
                    [
                      tradition ? tradition + ' Wedding' : 'Choose a planning template',
                      tradition ? 'Change template' : 'Choose template',
                      Boolean(tradition),
                      3,
                    ],
                  ] as const
                ).map(([label, action, done, step]) => (
                  <li key={step} className="flex items-center justify-between gap-3 py-4">
                    <span className="flex items-center gap-2">
                      {done ? (
                        <Icon name="check_circle" />
                      ) : (
                        <span className="size-5 shrink-0 rounded-full border border-outline" />
                      )}
                      <span className={done ? 'text-on-surface-variant line-through' : ''}>
                        {label}
                      </span>
                      {done && <span className="sr-only"> (completed)</span>}
                    </span>
                    <button
                      type="button"
                      onClick={() => (step === 2 ? editDetails('details') : onEdit(step))}
                      className={`max-w-1/2 shrink-0 cursor-pointer rounded-xl px-2 py-1 text-primary hover:underline ${done ? 'bg-secondary-container text-label-md' : 'text-label-lg'}`}
                    >
                      {action}
                    </button>
                  </li>
                ))}
                {hasEvents && (
                  <li className="flex items-center gap-2 py-4 text-on-surface-variant">
                    <Icon name="check_circle" />
                    <span className="line-through">Create your first event</span>
                    <span className="sr-only"> (completed)</span>
                  </li>
                )}
                {upcoming.slice(hasEvents ? 1 : 0).map(([label, action, href]) => (
                  <li key={label} className="flex items-center justify-between gap-3 py-4">
                    <span className="flex items-center gap-2">
                      <span className="size-5 shrink-0 rounded-full border border-outline" />
                      {label}
                    </span>
                    {href ? (
                      <Link
                        href={href}
                        className="shrink-0 rounded-xl px-2 py-1 text-label-lg text-primary hover:underline"
                      >
                        {action}
                      </Link>
                    ) : (
                      <button
                        disabled
                        className="shrink-0 cursor-not-allowed px-2 py-1 text-label-lg text-outline"
                      >
                        {action}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="grid gap-6 md:grid-cols-2">
            {emptyCards
              .filter(
                ([icon]) =>
                  !(
                    (icon === 'event' && hasEvents) ||
                    (icon === 'check_circle' && work?.tasks.length)
                  ),
              )
              .map(([icon, label, action, href]) => (
                <div
                  key={icon}
                  className="flex min-h-56 flex-col items-center justify-center gap-4 rounded-xl border border-outline-variant bg-white p-6 text-center"
                >
                  <span className="grid size-12 place-items-center rounded-full bg-surface-container-low text-primary">
                    <Icon name={icon} />
                  </span>
                  <h3 className="text-title-md">{label}</h3>
                  {href ? (
                    <Link
                      href={href}
                      className="rounded-xl border border-primary-container px-4 py-2 text-label-lg text-primary-container hover:bg-primary-fixed/30"
                    >
                      {action}
                    </Link>
                  ) : (
                    <button
                      disabled
                      className="cursor-not-allowed rounded-xl border border-outline-variant px-4 py-2 text-label-lg text-outline"
                    >
                      {action}
                    </button>
                  )}
                </div>
              ))}
          </section>
        </main>
      </div>
    </div>
  );
}
