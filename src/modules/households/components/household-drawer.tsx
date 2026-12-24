'use client';

import { useEffect, useRef, useState } from 'react';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import { formatEventDate, formatEventTime, shortZoneLabel } from '@/modules/events/event-time';
import type {
  CardStyle,
  HouseholdEventOption,
  HouseholdItem,
} from '@/modules/households/household.types';

export function HouseholdDrawer({
  open,
  mode,
  household,
  events,
  timeZone,
  onClose,
  onSaved,
  onRefreshConflict,
}: {
  open: boolean;
  mode: 'create' | 'edit';
  household?: HouseholdItem | undefined;
  events: HouseholdEventOption[];
  timeZone: string;
  onClose: () => void;
  onSaved: (household: HouseholdItem) => void;
  onRefreshConflict?: (() => Promise<boolean>) | undefined;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [cardStyle, setCardStyle] = useState<CardStyle>('GENERAL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; conflict?: boolean } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setContactName(household?.contactName ?? '');
      setEmail(household?.email ?? '');
      setCardStyle(household?.cardStyle ?? 'GENERAL');
      setSelectedIds(household ? household.replies.map((reply) => reply.eventId) : []);
      setError(null);
      if (!dialog.open) dialog.showModal();
      window.setTimeout(() => nameRef.current?.focus(), 0);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, household]);

  function toggleEvent(eventId: string) {
    setSelectedIds((current) =>
      current.includes(eventId) ? current.filter((id) => id !== eventId) : [...current, eventId],
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const trimmedName = contactName.trim();
    if (!trimmedName) {
      setError({ message: 'Enter a primary contact name.' });
      nameRef.current?.focus();
      return;
    }
    if (!selectedIds.length) {
      setError({ message: 'Select at least one wedding function for this family.' });
      return;
    }

    setSaving(true);
    try {
      const csrf = await teamCsrfToken();
      const isEdit = mode === 'edit' && household;
      const body = isEdit
        ? {
            rev: household.rev,
            contactName: trimmedName,
            email: email.trim() || null,
            cardStyle,
            eventIds: selectedIds,
          }
        : {
            contactName: trimmedName,
            ...(email.trim() && { email: email.trim() }),
            cardStyle,
            eventIds: selectedIds,
          };

      const response = await fetch(
        isEdit ? `/api/v1/households/${household.id}` : '/api/v1/households',
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: {
            'content-type': 'application/json',
            'x-csrf-token': csrf,
          },
          body: JSON.stringify(body),
        },
      );

      const payload = (await response.json().catch(() => ({}))) as {
        data?: { household?: HouseholdItem };
        error?: { code?: string; message?: string };
      };

      if (!response.ok || !payload.data?.household) {
        setError({
          message: payload.error?.message ?? 'Could not save the family record.',
          conflict: response.status === 409 || payload.error?.code === 'REV_CONFLICT',
        });
        return;
      }

      onSaved(payload.data.household);
      onClose();
    } catch {
      setError({ message: 'Connection failed. Your changes are still here — please try again.' });
    } finally {
      setSaving(false);
    }
  }

  const zone = shortZoneLabel(timeZone);
  const previewEvents = events.filter((ev) => selectedIds.includes(ev.id));

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="household-drawer-title"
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
              {mode === 'edit' ? 'Edit household' : 'New household'}
            </p>
            <h2 id="household-drawer-title" className="font-display text-headline-md text-primary">
              {mode === 'edit' ? household?.contactName || 'Edit family' : 'Add family'}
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
                    const ok = await onRefreshConflict();
                    if (ok) onClose();
                  }}
                  className="mt-2 cursor-pointer text-label-lg underline underline-offset-4"
                >
                  Refresh list
                </button>
              )}
            </div>
          )}

          <fieldset disabled={saving} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg text-primary">
                Primary contact name <span className="text-error">*</span>
              </span>
              <input
                ref={nameRef}
                type="text"
                required
                maxLength={120}
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="e.g. Shah family"
                className="min-h-11 rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md outline-none focus:border-primary-container"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg text-primary">Email (optional in draft)</span>
              <input
                type="email"
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="shah@example.com"
                className="min-h-11 rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md outline-none focus:border-primary-container"
              />
              {!email.trim() && (
                <span className="text-body-sm text-on-tertiary-fixed-variant">
                  A missing email blocks email sending only to this family.
                </span>
              )}
            </label>

            <fieldset className="flex flex-col gap-2">
              <legend className="text-label-lg text-primary">Invitation card wording</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-outline-variant bg-white p-3">
                  <input
                    type="radio"
                    name="cardStyle"
                    value="GENERAL"
                    checked={cardStyle === 'GENERAL'}
                    onChange={() => setCardStyle('GENERAL')}
                    className="mt-1 size-4 accent-primary-container"
                  />
                  <span>
                    <span className="block text-label-md text-primary">General card</span>
                    <span className="block text-body-sm text-on-surface-variant">
                      Omits contact name.
                    </span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-outline-variant bg-white p-3">
                  <input
                    type="radio"
                    name="cardStyle"
                    value="NAMED"
                    checked={cardStyle === 'NAMED'}
                    onChange={() => setCardStyle('NAMED')}
                    className="mt-1 size-4 accent-primary-container"
                  />
                  <span>
                    <span className="block text-label-md text-primary">Named card</span>
                    <span className="block text-body-sm text-on-surface-variant">
                      Includes contact name.
                    </span>
                  </span>
                </label>
              </div>
            </fieldset>

            <div className="rounded-xl border border-outline-variant bg-white p-4">
              <h3 className="mb-2 text-label-lg text-primary">Invited functions</h3>
              {events.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">
                  Create at least one event first before inviting families.
                </p>
              ) : (
                <div className="space-y-2">
                  {events.map((ev) => (
                    <label
                      key={ev.id}
                      className="flex cursor-pointer items-start gap-2.5 rounded-lg p-2 hover:bg-surface-container-low"
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(ev.id)}
                        onChange={() => toggleEvent(ev.id)}
                        className="mt-1 size-4 accent-primary-container"
                      />
                      <span className="min-w-0">
                        <span className="block text-body-md font-medium text-primary">
                          {ev.name}
                        </span>
                        <span className="block text-body-sm text-on-surface-variant">
                          {ev.localDate
                            ? `${formatEventDate(ev.localDate)}${ev.localTime ? ` · ${formatEventTime(ev.localTime)} ${zone}` : ''}`
                            : 'Date to be confirmed'}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-secondary-fixed-dim bg-secondary-container/30 p-4">
              <p className="text-label-sm tracking-wider text-secondary uppercase">Card preview</p>
              <p className="mt-1 font-display text-title-md text-primary">
                {cardStyle === 'NAMED'
                  ? `Dear ${contactName.trim() || 'Family'}, you are invited to:`
                  : 'You are warmly invited to:'}
              </p>
              {previewEvents.length === 0 ? (
                <p className="mt-1 text-body-sm text-on-surface-variant">
                  Select functions above to preview this household’s invitation.
                </p>
              ) : (
                <ul className="mt-2 space-y-1 text-body-sm text-primary">
                  {previewEvents.map((ev) => (
                    <li key={ev.id}>
                      • {ev.name}
                      {ev.localDate ? ` (${formatEventDate(ev.localDate)})` : ''}
                    </li>
                  ))}
                </ul>
              )}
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
              disabled={saving || events.length === 0}
              className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save family'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
