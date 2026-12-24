'use client';

import { useEffect, useRef, useState } from 'react';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import type { TaskEventOption, TaskItem, TaskMemberOption } from '@/modules/tasks/task.types';

export function TaskDrawer({
  open,
  mode,
  task,
  defaultEventId,
  events,
  members,
  onClose,
  onSaved,
}: {
  open: boolean;
  mode: 'create' | 'edit';
  task?: TaskItem | undefined;
  defaultEventId?: string | undefined;
  events: TaskEventOption[];
  members: TaskMemberOption[];
  onClose: () => void;
  onSaved: (task: TaskItem) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const resolvedEventId =
    task?.eventId && events.some((ev) => ev.id === task.eventId) ? task.eventId : '';
  const [title, setTitle] = useState(task?.title ?? '');
  const [eventId, setEventId] = useState(resolvedEventId || defaultEventId || '');
  const [assigneeId, setAssigneeId] = useState(task?.assigneeId ?? '');
  const [dueOn, setDueOn] = useState(task?.dueOn ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      const nextEventId =
        task?.eventId && events.some((ev) => ev.id === task.eventId)
          ? task.eventId
          : (defaultEventId ?? '');
      setTitle(task?.title ?? '');
      setEventId(nextEventId);
      setAssigneeId(task?.assigneeId ?? '');
      setDueOn(task?.dueOn ?? '');
      setError('');
      if (!dialog.open) dialog.showModal();
      window.setTimeout(() => titleRef.current?.focus(), 0);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, task, defaultEventId, events]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError('');

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Enter a task title.');
      titleRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      const csrf = await teamCsrfToken();
      const isEdit = mode === 'edit' && task;
      const body = isEdit
        ? {
            title: trimmedTitle,
            eventId: eventId || null,
            assigneeId: assigneeId || null,
            ...(dueOn !== (task.dueOn ?? '') && { dueOn: dueOn || null }),
          }
        : {
            title: trimmedTitle,
            ...(eventId && { eventId }),
            ...(assigneeId && { assigneeId }),
            ...(dueOn && { dueOn }),
          };

      const response = await fetch(isEdit ? `/api/v1/tasks/${task.id}` : '/api/v1/tasks', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify(body),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        data?: { task?: TaskItem };
        error?: { message?: string };
      };

      if (!response.ok) {
        setError(payload.error?.message ?? 'Could not save the task. Please try again.');
        return;
      }

      if (!payload.data?.task) {
        setError('Saved response was incomplete. Refresh to confirm.');
        return;
      }

      onSaved(payload.data.task);
      onClose();
    } catch {
      setError('Connection failed. Your changes are still here — please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="task-drawer-title"
      onCancel={(e) => {
        if (saving) e.preventDefault();
        else onClose();
      }}
      onClose={onClose}
      className="fixed inset-0 m-auto max-h-[92dvh] w-[min(34rem,calc(100%-1.5rem))] overflow-y-auto rounded-2xl border border-outline-variant bg-surface p-0 text-on-surface shadow-dashboard backdrop:bg-primary/40 sm:mr-0 sm:ml-auto sm:h-dvh sm:max-h-dvh sm:w-[min(32rem,100%)] sm:rounded-r-none"
    >
      <div className="flex min-h-full flex-col">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-outline-variant bg-white px-5 py-4 sm:px-6">
          <div>
            <p className="text-label-sm tracking-wider text-secondary uppercase">
              {mode === 'edit' ? 'Edit task' : 'New task'}
            </p>
            <h2 id="task-drawer-title" className="font-display text-headline-md text-primary">
              {mode === 'edit' ? 'Update checklist item' : 'Add task'}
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

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
          {error && (
            <p
              role="alert"
              className="rounded-xl border border-error/30 bg-error-container/60 p-3.5 text-body-sm text-on-error-container"
            >
              {error}
            </p>
          )}

          <fieldset disabled={saving} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg text-primary">
                Task title <span className="text-error">*</span>
              </span>
              <input
                ref={titleRef}
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Confirm caterer menu"
                className="min-h-11 rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md outline-none focus:border-primary-container"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg text-primary">Linked function (optional)</span>
              <select
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                className="min-h-11 rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md outline-none focus:border-primary-container"
              >
                <option value="">General wedding task</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg text-primary">Assigned to (optional)</span>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="min-h-11 rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md outline-none focus:border-primary-container"
              >
                <option value="">Unassigned</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.fullName} ({member.role === 'ADMIN' ? 'Admin' : 'Organiser'})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg text-primary">Due date (optional)</span>
              <input
                type="date"
                value={dueOn}
                onChange={(e) => setDueOn(e.target.value)}
                className="min-h-11 rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md outline-none focus:border-primary-container"
              />
              {mode === 'edit' && task?.dueMode === 'AUTO' && (
                <span className="text-body-sm text-on-surface-variant">
                  This deadline updates automatically when the wedding date moves. Editing or
                  clearing it makes it fixed.
                </span>
              )}
            </label>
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
              {saving ? 'Saving…' : 'Save task'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
