'use client';

import Link from 'next/link';
import { AdminDayModeLink } from '@/components/admin-day-mode-link';
import { AvatarBadge } from '@/components/avatar-badge';
import { LiveStreamIcon } from '@/components/live-stream-icon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import { formatEventDate } from '@/modules/events/event-time';
import { TaskDrawer } from '@/modules/tasks/components/task-drawer';
import type { TaskItem, TaskListData, TaskStatus } from '@/modules/tasks/task.types';

const navItems = [
  { icon: 'dashboard', label: 'Overview', href: '/onboarding', active: false },
  { icon: 'event', label: 'Events', href: '/events', active: false },
  { icon: 'check_circle', label: 'Tasks', href: '/tasks', active: true },
  { icon: 'payments', label: 'Expenses', href: '/expenses', active: false },
  { icon: 'storefront', label: 'Vendors', href: '/vendors', active: false },
  { icon: 'group', label: 'Guest Management', href: '/guests', active: false },
  { icon: 'mail', label: 'Invitations', href: '/invitations', active: false },
  { icon: 'language', label: 'Wedding Website', href: '/website', active: false },
  { icon: 'photo_library', label: 'Photo Gallery', href: '/gallery', active: false },
  { icon: 'live_tv', label: 'Live Streaming', href: '/live-streaming', active: false },
  { icon: 'diversity_3', label: 'Team Members', href: '/team', active: false },
] as const;

function ConfirmDeleteTaskDialog({
  taskTitle,
  open,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  taskTitle: string;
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
      aria-labelledby="confirm-delete-task-title"
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else onCancel();
      }}
      onClose={() => {
        if (!busy && open) onCancel();
      }}
      className="fixed inset-0 m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl border border-outline-variant bg-white p-6 text-on-surface shadow-dashboard backdrop:bg-primary/40"
    >
      <h2 id="confirm-delete-task-title" className="font-display text-headline-md text-primary">
        Delete task?
      </h2>
      <p className="mt-2 text-body-md text-on-surface-variant">
        Remove <strong>{taskTitle}</strong> from your planning checklist? Any overdue alert for this
        task will clear immediately.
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
          {busy ? 'Deleting…' : 'Delete task'}
        </button>
      </div>
    </dialog>
  );
}

export function TasksView({
  fullName,
  weddingName,
  weddingDateLabel,
  initials,
  weddingAvatarUrl,
  userAvatarUrl,
  initialData,
  initialFilter,
  localOnly,
  showDayMode = false,
}: {
  fullName: string;
  weddingName: string;
  weddingDateLabel: string;
  initials: string;
  weddingAvatarUrl?: string | null;
  userAvatarUrl?: string | null;
  initialData: TaskListData;
  initialFilter: { status: '' | TaskStatus; eventId: string; assigneeId: string };
  localOnly: boolean;
  showDayMode?: boolean;
}) {
  const [items, setItems] = useState<TaskItem[]>(initialData.items);
  const [statusFilter, setStatusFilter] = useState<'' | TaskStatus>(initialFilter.status);
  const [eventFilter, setEventFilter] = useState(initialFilter.eventId);
  const [assigneeFilter, setAssigneeFilter] = useState(initialFilter.assigneeId);

  useEffect(() => {
    const params = new URLSearchParams();
    if (statusFilter) params.set('status', statusFilter);
    if (eventFilter) params.set('eventId', eventFilter);
    if (assigneeFilter) params.set('assigneeId', assigneeFilter);
    const query = params.toString();
    const nextUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [statusFilter, eventFilter, assigneeFilter]);

  const [drawer, setDrawer] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    task?: TaskItem | undefined;
  }>({ open: false, mode: 'create' });

  const [togglingIds, setTogglingIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState<TaskItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [pageError, setPageError] = useState('');

  const counts = useMemo(() => {
    const pending = items.filter((item) => item.status === 'PENDING').length;
    const overdue = items.filter((item) => item.overdue).length;
    return {
      total: items.length,
      pending,
      completed: items.length - pending,
      overdue,
    };
  }, [items]);

  const visibleItems = useMemo(() => {
    return items
      .filter((item) => !statusFilter || item.status === statusFilter)
      .filter((item) => !eventFilter || item.eventId === eventFilter)
      .filter((item) => !assigneeFilter || item.assigneeId === assigneeFilter)
      .slice()
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'PENDING' ? -1 : 1;
        const dueA = a.dueOn ?? '9999-99-99';
        const dueB = b.dueOn ?? '9999-99-99';
        if (dueA !== dueB) return dueA.localeCompare(dueB);
        return a.id.localeCompare(b.id);
      });
  }, [items, statusFilter, eventFilter, assigneeFilter]);

  function handleSaved(saved: TaskItem) {
    setItems((current) => {
      const exists = current.some((item) => item.id === saved.id);
      if (exists) return current.map((item) => (item.id === saved.id ? saved : item));
      return [...current, saved];
    });
    setFeedback(`Saved "${saved.title}".`);
    setPageError('');
  }

  async function toggleStatus(task: TaskItem) {
    if (togglingIds.includes(task.id)) return;
    const prevStatus = task.status;
    const nextStatus: TaskStatus = prevStatus === 'PENDING' ? 'COMPLETED' : 'PENDING';
    setTogglingIds((current) => [...current, task.id]);
    setPageError('');
    setFeedback('');
    // Optimistically reflect the toggle immediately and revert on failure.
    setItems((current) =>
      current.map((item) => (item.id === task.id ? { ...item, status: nextStatus } : item)),
    );
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch(`/api/v1/tasks/${task.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        data?: { task?: TaskItem };
        error?: { message?: string };
      };
      if (!response.ok || !payload.data?.task) {
        setItems((current) =>
          current.map((item) => (item.id === task.id ? { ...item, status: prevStatus } : item)),
        );
        setPageError(payload.error?.message ?? 'Could not update the task status.');
        return;
      }
      const updated = payload.data.task;
      setItems((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setFeedback(
        updated.status === 'COMPLETED'
          ? `Completed "${updated.title}".`
          : `Reopened "${updated.title}".`,
      );
    } catch {
      setItems((current) =>
        current.map((item) => (item.id === task.id ? { ...item, status: prevStatus } : item)),
      );
      setPageError('Connection failed while updating the task. Please try again.');
    } finally {
      setTogglingIds((current) => current.filter((id) => id !== task.id));
    }
  }

  async function confirmDelete() {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch(`/api/v1/tasks/${deleting.id}`, {
        method: 'DELETE',
        headers: { 'x-csrf-token': csrf },
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        setDeleteError(payload.error?.message ?? 'Could not delete the task.');
        return;
      }
      const removedTitle = deleting.title;
      setItems((current) => current.filter((item) => item.id !== deleting.id));
      setDeleting(null);
      setDeleteError('');
      setFeedback(`Deleted "${removedTitle}".`);
    } catch {
      setDeleteError('Connection failed while deleting the task. Please try again.');
    } finally {
      setDeleteBusy(false);
    }
  }

  const hasActiveFilter = Boolean(statusFilter || eventFilter || assigneeFilter);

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
            <h1 className="text-headline-sm font-bold tracking-tight">Tasks</h1>
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {!localOnly && (
              <button
                type="button"
                onClick={() => setDrawer({ open: true, mode: 'create' })}
                className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary"
              >
                + <span className="max-[420px]:sr-only">Add task</span>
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
              <h2 className="font-display text-headline-lg text-primary">Planning checklist</h2>
              <p className="mt-1 text-body-md text-on-surface-variant">
                Assign tasks, track deadlines in {initialData.timeZone}, and link work to each
                function.
              </p>
            </div>
            {!localOnly && (
              <div className="flex flex-wrap gap-2 text-label-md">
                <span className="rounded-full border border-outline-variant bg-white px-3 py-1 text-primary">
                  {counts.total} total
                </span>
                <span className="rounded-full bg-secondary-container/70 px-3 py-1 text-primary">
                  {counts.pending} pending
                </span>
                <span className="rounded-full bg-surface-container-high px-3 py-1 text-on-surface-variant">
                  {counts.completed} completed
                </span>
                {counts.overdue > 0 && (
                  <span className="rounded-full bg-error-container px-3 py-1 text-on-error-container">
                    {counts.overdue} overdue
                  </span>
                )}
              </div>
            )}
          </div>

          {localOnly ? (
            <div
              role="note"
              className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-4 text-body-sm text-on-tertiary-fixed"
            >
              You are signed in with a local auto-login draft account. Create, assign, and complete
              individual tasks using a verified account with a saved wedding workspace.
            </div>
          ) : (
            <>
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

              <section
                aria-label="Filter tasks"
                className="flex flex-wrap items-center gap-3 rounded-2xl border border-outline-variant bg-white p-4"
              >
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Task status">
                  {(
                    [
                      ['', 'All'],
                      ['PENDING', 'Pending'],
                      ['COMPLETED', 'Completed'],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setStatusFilter(value)}
                      aria-pressed={statusFilter === value}
                      className={`min-h-9 cursor-pointer rounded-full px-3.5 py-1.5 text-label-md ${
                        statusFilter === value
                          ? 'bg-primary-container text-white'
                          : 'border border-outline-variant bg-white text-on-surface-variant hover:bg-surface-container-low'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Filter by function"
                  value={eventFilter}
                  onChange={(e) => setEventFilter(e.target.value)}
                  className="min-h-9 rounded-xl border border-outline-variant bg-white px-3 py-1.5 text-body-sm outline-none focus:border-primary-container"
                >
                  <option value="">All functions</option>
                  {initialData.events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by assignee"
                  value={assigneeFilter}
                  onChange={(e) => setAssigneeFilter(e.target.value)}
                  className="min-h-9 rounded-xl border border-outline-variant bg-white px-3 py-1.5 text-body-sm outline-none focus:border-primary-container"
                >
                  <option value="">Anyone</option>
                  {initialData.members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.fullName}
                    </option>
                  ))}
                </select>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('');
                      setEventFilter('');
                      setAssigneeFilter('');
                    }}
                    className="ml-auto cursor-pointer text-label-md text-primary-container hover:underline"
                  >
                    Clear filters
                  </button>
                )}
              </section>

              {visibleItems.length === 0 ? (
                <section className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-outline-variant bg-white p-10 text-center">
                  <span className="grid size-14 place-items-center rounded-full bg-surface-container-low text-primary">
                    <span aria-hidden="true" className="symbol text-[28px]">
                      check_circle
                    </span>
                  </span>
                  <h3 className="font-display text-headline-md text-primary">
                    {counts.total === 0 ? 'Your checklist starts here' : 'No tasks match filters'}
                  </h3>
                  <p className="max-w-md text-body-md text-on-surface-variant">
                    {counts.total === 0
                      ? 'Add your first task, assign it to a family member, or link it to a wedding function.'
                      : 'Try clearing a filter to see all saved tasks.'}
                  </p>
                  {counts.total === 0 && (
                    <button
                      type="button"
                      onClick={() => setDrawer({ open: true, mode: 'create' })}
                      className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary"
                    >
                      + Add your first task
                    </button>
                  )}
                </section>
              ) : (
                <ul className="divide-y divide-outline-variant/60 overflow-hidden rounded-2xl border border-outline-variant bg-white shadow-ambient">
                  {visibleItems.map((task) => {
                    const done = task.status === 'COMPLETED';
                    const busy = togglingIds.includes(task.id);
                    return (
                      <li
                        key={task.id}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={done}
                            aria-label={
                              done ? `Mark "${task.title}" pending` : `Complete "${task.title}"`
                            }
                            disabled={busy}
                            onClick={() => toggleStatus(task)}
                            className={`mt-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md border transition-colors disabled:opacity-50 ${
                              done
                                ? 'border-primary-container bg-primary-container text-white'
                                : 'border-outline bg-white hover:border-primary-container'
                            }`}
                          >
                            {done && (
                              <span aria-hidden="true" className="symbol text-[16px]">
                                check
                              </span>
                            )}
                          </button>

                          <div className="min-w-0 space-y-1.5">
                            <p
                              className={`text-body-md font-medium break-words ${
                                done ? 'text-on-surface-variant line-through' : 'text-primary'
                              }`}
                            >
                              {task.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-label-sm">
                              {task.overdue && (
                                <span className="rounded-full bg-error-container px-2.5 py-0.5 text-on-error-container">
                                  Overdue
                                </span>
                              )}
                              {task.dueOn ? (
                                <span className="rounded-full bg-surface-container-low px-2.5 py-0.5 text-on-surface-variant">
                                  Due {formatEventDate(task.dueOn)}
                                </span>
                              ) : (
                                <span className="rounded-full bg-surface-container-low px-2.5 py-0.5 text-outline">
                                  No due date
                                </span>
                              )}
                              {task.dueMode === 'AUTO' && (
                                <span className="rounded-full bg-secondary-container/70 px-2 py-0.5 text-primary">
                                  Auto
                                </span>
                              )}
                              {task.dueMode === 'MANUAL' && (
                                <span className="rounded-full bg-surface-container-high px-2 py-0.5 text-on-surface-variant">
                                  Manual
                                </span>
                              )}
                              {task.eventId && task.eventName && (
                                <Link
                                  href={`/events/${task.eventId}`}
                                  className="rounded-full border border-outline-variant px-2.5 py-0.5 text-primary hover:bg-surface-container-low"
                                >
                                  {task.eventName}
                                </Link>
                              )}
                              {task.assigneeName && (
                                <span className="rounded-full bg-tertiary-fixed/50 px-2.5 py-0.5 text-on-tertiary-fixed">
                                  {task.assigneeName}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2 pl-9 sm:pl-0">
                          <button
                            type="button"
                            onClick={() => setDrawer({ open: true, mode: 'edit', task })}
                            className="min-h-9 cursor-pointer rounded-xl border border-outline-variant px-3 py-1.5 text-label-md text-primary hover:bg-surface-container-low"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError('');
                              setDeleting(task);
                            }}
                            className="min-h-9 cursor-pointer rounded-xl px-3 py-1.5 text-label-md text-error hover:bg-error-container/50"
                          >
                            Delete
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </main>
      </div>

      {!localOnly && (
        <TaskDrawer
          open={drawer.open}
          mode={drawer.mode}
          task={drawer.task}
          defaultEventId={eventFilter || undefined}
          events={initialData.events}
          members={initialData.members}
          onClose={() => setDrawer((prev) => ({ ...prev, open: false }))}
          onSaved={handleSaved}
        />
      )}

      <ConfirmDeleteTaskDialog
        taskTitle={deleting?.title ?? 'this task'}
        open={Boolean(deleting)}
        busy={deleteBusy}
        error={deleteError}
        onCancel={() => {
          setDeleting(null);
          setDeleteError('');
        }}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
