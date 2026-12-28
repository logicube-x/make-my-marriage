'use client';

import type { CampaignSummary, Delivery, MailPurpose } from '@/modules/mail/preview.types';
import { InvitationsView } from '@/modules/households/components/invitations-view';
import Link from 'next/link';
import { AdminDayModeLink } from '@/components/admin-day-mode-link';
import { LiveStreamIcon } from '@/components/live-stream-icon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import { HouseholdDrawer } from '@/modules/households/components/household-drawer';
import type {
  HouseholdItem,
  HouseholdListData,
  RsvpAnswer,
} from '@/modules/households/household.types';

const navItems = [
  { icon: 'dashboard', label: 'Overview', href: '/onboarding', active: false },
  { icon: 'event', label: 'Events', href: '/events', active: false },
  { icon: 'check_circle', label: 'Tasks', href: '/tasks', active: false },
  { icon: 'payments', label: 'Expenses', href: '/expenses', active: false },
  { icon: 'storefront', label: 'Vendors', href: '/vendors', active: false },
  { icon: 'group', label: 'Guest Management', href: '/guests', active: true },
  { icon: 'mail', label: 'Invitations', href: '/invitations', active: false },
  { icon: 'language', label: 'Wedding Website', href: '/website', active: false },
  { icon: 'photo_library', label: 'Photo Gallery', href: null, active: false },
  { icon: 'live_tv', label: 'Live Streaming', href: '/live-streaming', active: false },
  { icon: 'diversity_3', label: 'Team Members', href: '/team', active: false },
] as const;

function familyOverallStatus(item: HouseholdItem): RsvpAnswer {
  if (item.replies.some((entry) => entry.answer === 'YES')) return 'YES';
  if (item.replies.length && item.replies.every((entry) => entry.answer === 'NO')) return 'NO';
  return 'PENDING';
}

const replyLabels: Record<RsvpAnswer, { label: string; className: string }> = {
  YES: { label: 'Attending', className: 'bg-secondary-container/70 text-primary' },
  NO: { label: 'Not attending', className: 'bg-surface-container-high text-on-surface-variant' },
  PENDING: { label: 'Awaiting response', className: 'bg-tertiary-fixed/50 text-on-tertiary-fixed' },
};

function PrivateLinkDialog({
  data,
  onClose,
}: {
  data: { contactName: string; inviteUrl: string; expiresAt: string } | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (data) {
      setCopied(false);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [data]);

  async function copy() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.inviteUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="family-link-title"
      onCancel={onClose}
      onClose={() => {
        if (data) onClose();
      }}
      className="fixed inset-0 m-auto w-[min(32rem,calc(100%-2rem))] rounded-2xl border border-outline-variant bg-white p-6 text-on-surface shadow-dashboard backdrop:bg-primary/40"
    >
      <h2 id="family-link-title" className="font-display text-headline-md text-primary">
        Private link for {data?.contactName}
      </h2>
      <p className="mt-2 rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-3 text-body-sm text-on-tertiary-fixed">
        Anyone with this link can reply for this household. Any previous link has been revoked while
        keeping existing replies intact. Copy it now — it will not be shown again.
      </p>
      <input
        type="text"
        readOnly
        value={data?.inviteUrl ?? ''}
        onFocus={(e) => e.currentTarget.select()}
        className="mt-4 min-h-11 w-full rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2 text-body-sm"
      />
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={copy}
          className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary"
        >
          {copied ? 'Copied!' : 'Copy link'}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="min-h-10 cursor-pointer rounded-xl border border-outline-variant px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low"
        >
          Done
        </button>
      </div>
    </dialog>
  );
}

function ConfirmRemoveFamilyDialog({
  family,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  family: HouseholdItem | null;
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
    if (family) {
      if (!dialog.open) dialog.showModal();
      cancelRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [family]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="remove-family-title"
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else onCancel();
      }}
      onClose={() => {
        if (!busy && family) onCancel();
      }}
      className="fixed inset-0 m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl border border-outline-variant bg-white p-6 text-on-surface shadow-dashboard backdrop:bg-primary/40"
    >
      <h2 id="remove-family-title" className="font-display text-headline-md text-primary">
        Remove {family?.contactName}?
      </h2>
      <p className="mt-2 text-body-md text-on-surface-variant">
        This removes the contact record and immediately revokes its private invitation link and any
        open guest sessions.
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
          {busy ? 'Removing…' : 'Remove family'}
        </button>
      </div>
    </dialog>
  );
}

export function GuestsView({
  invitations = false,
  deliveries = {},
  initialCampaigns = [],
  initialPurpose,
  initialEventId,
  fullName,
  weddingName,
  weddingDateLabel,
  initials,
  initialData,
  initialEventFilter = '',
  localOnly,
  showDayMode = false,
}: {
  invitations?: boolean;
  deliveries?: Record<string, Delivery>;
  initialCampaigns?: CampaignSummary[];
  initialPurpose?: MailPurpose;
  initialEventId?: string;
  fullName: string;
  weddingName: string;
  weddingDateLabel: string;
  initials: string;
  initialData: HouseholdListData;
  initialEventFilter?: string;
  localOnly: boolean;
  showDayMode?: boolean;
}) {
  const [items, setItems] = useState(initialData.items);
  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState(() =>
    initialData.events.some((event) => event.id === initialEventFilter) ? initialEventFilter : '',
  );
  const [answerFilter, setAnswerFilter] = useState<'' | RsvpAnswer>('');
  const [drawer, setDrawer] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    household?: HouseholdItem | undefined;
  }>({ open: false, mode: 'create' });
  const [linkModal, setLinkModal] = useState<{
    contactName: string;
    inviteUrl: string;
    expiresAt: string;
  } | null>(null);
  const [linkBusyId, setLinkBusyId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<HouseholdItem | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [pageError, setPageError] = useState('');

  const counts = useMemo(() => {
    let yes = 0;
    let no = 0;
    let pending = 0;
    if (eventFilter) {
      for (const item of items) {
        const reply = item.replies.find((entry) => entry.eventId === eventFilter);
        if (!reply) continue;
        if (reply.answer === 'YES') yes += 1;
        else if (reply.answer === 'NO') no += 1;
        else pending += 1;
      }
      return { total: yes + no + pending, yes, no, pending };
    }
    for (const item of items) {
      const status = familyOverallStatus(item);
      if (status === 'YES') yes += 1;
      else if (status === 'NO') no += 1;
      else pending += 1;
    }
    return { total: items.length, yes, no, pending };
  }, [items, eventFilter]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (q && !item.contactName.toLowerCase().includes(q)) return false;
      if (eventFilter && answerFilter) {
        return item.replies.some(
          (entry) => entry.eventId === eventFilter && entry.answer === answerFilter,
        );
      }
      if (eventFilter) return item.replies.some((entry) => entry.eventId === eventFilter);
      if (answerFilter) return familyOverallStatus(item) === answerFilter;
      return true;
    });
  }, [items, search, eventFilter, answerFilter]);

  async function refreshList(): Promise<boolean> {
    try {
      const response = await fetch('/api/v1/households', { cache: 'no-store' });
      if (!response.ok) {
        setPageError('Could not refresh guest list.');
        return false;
      }
      const payload = (await response.json()) as { data?: HouseholdListData };
      if (!payload.data) return false;
      setItems(payload.data.items);
      setPageError('');
      return true;
    } catch {
      setPageError('Could not refresh guest list.');
      return false;
    }
  }

  function handleSaved(saved: HouseholdItem) {
    setItems((current) => {
      const exists = current.some((item) => item.id === saved.id);
      if (exists) return current.map((item) => (item.id === saved.id ? saved : item));
      return [...current, saved].sort((a, b) => a.contactName.localeCompare(b.contactName));
    });
    setFeedback(`Saved "${saved.contactName}".`);
    setPageError('');
  }

  async function handleGenerateLink(household: HouseholdItem) {
    if (linkBusyId) return;
    setLinkBusyId(household.id);
    setPageError('');
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch(`/api/v1/households/${household.id}/replace-link`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-csrf-token': csrf },
        body: '{}',
      });
      const payload = (await response.json().catch(() => ({}))) as {
        data?: { inviteUrl?: string; inviteVersion?: number; expiresAt?: string };
        error?: { message?: string };
      };
      if (!response.ok || !payload.data?.inviteUrl || payload.data.inviteVersion === undefined) {
        setPageError(payload.error?.message ?? 'Could not issue private invitation link.');
        return;
      }
      setItems((current) =>
        current.map((item) =>
          item.id === household.id
            ? { ...item, inviteVersion: payload.data!.inviteVersion!, hasActiveLink: true }
            : item,
        ),
      );
      setLinkModal({
        contactName: household.contactName,
        inviteUrl: payload.data.inviteUrl,
        expiresAt: payload.data.expiresAt ?? '',
      });
    } catch {
      setPageError('Connection failed while generating link.');
    } finally {
      setLinkBusyId(null);
    }
  }

  async function confirmRemove() {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    setRemoveError('');
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch(`/api/v1/households/${removing.id}`, {
        method: 'DELETE',
        headers: { 'x-csrf-token': csrf },
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        setRemoveError(payload.error?.message ?? 'Could not remove this family.');
        return;
      }
      const removedName = removing.contactName;
      setItems((current) => current.filter((item) => item.id !== removing.id));
      setRemoving(null);
      setRemoveError('');
      setFeedback(`Removed "${removedName}".`);
    } catch {
      setRemoveError('Connection failed while removing the family.');
    } finally {
      setRemoveBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh bg-surface text-on-surface">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 overflow-y-auto border-r border-outline-variant bg-white p-4 lg:flex">
        <div className="flex items-center gap-2 p-1">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary-container font-display text-[22px] text-primary">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-headline-md text-primary">{weddingName}</p>
            <p className="text-body-sm text-on-surface-variant">{weddingDateLabel}</p>
          </div>
        </div>
        <nav aria-label="Wedding workspace" className="space-y-1 text-label-lg">
          {navItems.map((item) =>
            item.href ? (
              <Link
                key={item.label}
                href={item.href}
                aria-current={
                  item.href === (invitations ? '/invitations' : '/guests') ? 'page' : undefined
                }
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
            ) : (
              <div key={item.label} className="flex items-center gap-2 rounded-lg p-2 text-outline">
                <span aria-hidden="true" className="symbol text-[21px]">
                  {item.icon}
                </span>
                {item.label}
              </div>
            ),
          )}
          {showDayMode && <AdminDayModeLink />}
        </nav>
        <Link href="/#faqs" className="mt-auto p-2 text-label-lg hover:underline">
          Help &amp; Support
        </Link>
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
            <h1 className="text-headline-sm font-bold tracking-tight">
              {invitations ? 'Invitations' : 'Guest Management'}
            </h1>
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {!localOnly && (
              <button
                type="button"
                onClick={() => setDrawer({ open: true, mode: 'create' })}
                className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary"
              >
                + <span className="max-[420px]:sr-only">Add family</span>
              </button>
            )}
            <Link
              href="/account"
              aria-label="My account"
              className="grid size-9 place-items-center rounded-full bg-secondary-container text-label-lg text-primary"
            >
              {fullName.slice(0, 1).toUpperCase()}
            </Link>
            <LogoutButton compact />
          </div>
        </header>

        {invitations && !localOnly ? (
          <main className="mx-auto max-w-[1200px] p-4 sm:p-6">
            {feedback && (
              <p role="status" className="mb-3 text-primary">
                {feedback}
              </p>
            )}
            {pageError && (
              <p role="alert" className="mb-3 text-error">
                {pageError}
              </p>
            )}
            <InvitationsView
              initialDeliveries={deliveries}
              initialCampaigns={initialCampaigns}
              {...(initialPurpose && { initialPurpose })}
              {...(initialEventId && { initialEventId })}
              timeZone={initialData.timeZone}
              onSent={(id) =>
                setItems((old) =>
                  old.map((item) => (item.id === id ? { ...item, hasActiveLink: true } : item)),
                )
              }
              items={items}
              events={initialData.events}
              onEdit={(household) =>
                setDrawer(
                  household
                    ? { open: true, mode: 'edit', household }
                    : { open: true, mode: 'create' },
                )
              }
              onLink={handleGenerateLink}
              busy={Boolean(linkBusyId)}
            />
          </main>
        ) : (
          <main className="mx-auto flex max-w-[1088px] flex-col gap-6 p-5 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-headline-lg text-primary">Invited families</h2>
                <p className="mt-1 text-body-md text-on-surface-variant">
                  One primary contact per household. Counts families, not individual guests.
                </p>
              </div>
              {!localOnly && (
                <div className="flex flex-wrap gap-2 text-label-md">
                  <span className="rounded-full border border-outline-variant bg-white px-3 py-1 text-primary">
                    {counts.total} {counts.total === 1 ? 'family' : 'families'}
                  </span>
                  <span className="rounded-full bg-secondary-container/70 px-3 py-1 text-primary">
                    {counts.yes} attending
                  </span>
                  <span className="rounded-full bg-surface-container-high px-3 py-1 text-on-surface-variant">
                    {counts.no} not attending
                  </span>
                  <span className="rounded-full bg-tertiary-fixed/50 px-3 py-1 text-on-tertiary-fixed">
                    {counts.pending} awaiting
                  </span>
                </div>
              )}
            </div>

            {localOnly ? (
              <div
                role="note"
                className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-4 text-body-sm text-on-tertiary-fixed"
              >
                You are signed in with a local auto-login draft account. Guest management requires a
                verified account with a saved wedding workspace.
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
                  aria-label="Filter families"
                  className="flex flex-wrap items-center gap-3 rounded-2xl border border-outline-variant bg-white p-4"
                >
                  <input
                    type="search"
                    aria-label="Search family name"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search family name…"
                    className="min-h-9 flex-1 rounded-xl border border-outline-variant bg-white px-3 py-1.5 text-body-sm outline-none focus:border-primary-container sm:max-w-xs"
                  />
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
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reply status">
                    {(
                      [
                        ['', 'All'],
                        ['YES', 'Attending'],
                        ['NO', 'Not attending'],
                        ['PENDING', 'Awaiting'],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setAnswerFilter(value)}
                        aria-pressed={answerFilter === value}
                        className={`min-h-9 cursor-pointer rounded-full px-3 py-1 text-label-md ${
                          answerFilter === value
                            ? 'bg-primary-container text-white'
                            : 'border border-outline-variant bg-white text-on-surface-variant hover:bg-surface-container-low'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </section>

                {visibleItems.length === 0 ? (
                  <section className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-outline-variant bg-white p-10 text-center">
                    <span className="grid size-14 place-items-center rounded-full bg-surface-container-low text-primary">
                      <span aria-hidden="true" className="symbol text-[28px]">
                        group
                      </span>
                    </span>
                    <h3 className="font-display text-headline-md text-primary">
                      {items.length === 0 ? 'Bring your guests together' : 'No matching families'}
                    </h3>
                    <p className="max-w-md text-body-md text-on-surface-variant">
                      {items.length === 0
                        ? 'Add one primary contact per household, choose their invited functions, and share a private RSVP link.'
                        : 'Try clearing your search or filter.'}
                    </p>
                    {items.length === 0 && (
                      <button
                        type="button"
                        onClick={() => setDrawer({ open: true, mode: 'create' })}
                        className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary"
                      >
                        + Add your first family
                      </button>
                    )}
                  </section>
                ) : (
                  <ul className="space-y-3">
                    {visibleItems.map((family) => (
                      <li
                        key={family.id}
                        className="flex flex-col gap-4 rounded-2xl border border-outline-variant bg-white p-5 shadow-ambient sm:flex-row sm:items-start sm:justify-between"
                      >
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-headline-md text-primary">
                              {family.contactName}
                            </h3>
                            <span className="rounded-full bg-surface-container-low px-2.5 py-0.5 text-label-sm text-primary">
                              {family.cardStyle === 'NAMED' ? 'Named card' : 'General card'}
                            </span>
                            {!family.email && (
                              <span className="rounded-full bg-tertiary-fixed/60 px-2.5 py-0.5 text-label-sm text-on-tertiary-fixed">
                                Email missing
                              </span>
                            )}
                            {family.hasActiveLink && (
                              <span className="rounded-full bg-secondary-container/50 px-2.5 py-0.5 text-label-sm text-primary">
                                Link active
                              </span>
                            )}
                          </div>
                          {family.email && (
                            <p className="text-body-sm text-on-surface-variant">{family.email}</p>
                          )}
                          <div className="flex flex-wrap gap-2">
                            {!family.replies.length && (
                              <span className="text-body-sm text-on-surface-variant">
                                Edit this family and select a function to share a link.
                              </span>
                            )}
                            {family.replies.map((reply) => {
                              const style = replyLabels[reply.answer];
                              return (
                                <span
                                  key={reply.eventId}
                                  className={`rounded-full px-2.5 py-1 text-label-sm ${style.className}`}
                                >
                                  {reply.eventName}: {style.label}
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                          <button
                            type="button"
                            disabled={linkBusyId === family.id || !family.replies.length}
                            onClick={() => handleGenerateLink(family)}
                            className="min-h-9 cursor-pointer rounded-xl bg-primary-container px-3.5 py-1.5 text-label-md text-white hover:bg-primary disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {linkBusyId === family.id
                              ? 'Generating…'
                              : family.hasActiveLink
                                ? 'Replace link'
                                : 'Get private link'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDrawer({ open: true, mode: 'edit', household: family })
                            }
                            className="min-h-9 cursor-pointer rounded-xl border border-outline-variant px-3 py-1.5 text-label-md text-primary hover:bg-surface-container-low"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRemoveError('');
                              setRemoving(family);
                            }}
                            className="min-h-9 cursor-pointer rounded-xl px-3 py-1.5 text-label-md text-error hover:bg-error-container/50"
                          >
                            Remove
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </main>
        )}
      </div>

      {!localOnly && (
        <HouseholdDrawer
          open={drawer.open}
          mode={drawer.mode}
          household={drawer.household}
          events={initialData.events}
          timeZone={initialData.timeZone}
          onClose={() => setDrawer((prev) => ({ ...prev, open: false }))}
          onSaved={handleSaved}
          onRefreshConflict={refreshList}
        />
      )}

      <PrivateLinkDialog data={linkModal} onClose={() => setLinkModal(null)} />

      <ConfirmRemoveFamilyDialog
        family={removing}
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
