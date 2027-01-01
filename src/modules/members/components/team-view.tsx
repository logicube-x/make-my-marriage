'use client';

import Link from 'next/link';
import { AdminDayModeLink } from '@/components/admin-day-mode-link';
import { AvatarBadge } from '@/components/avatar-badge';
import { LiveStreamIcon } from '@/components/live-stream-icon';
import { useEffect, useRef, useState } from 'react';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { notifySessionChange } from '@/modules/auth/components/session-sync';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import { InviteMemberDrawer } from '@/modules/members/components/invite-member-drawer';
import type { TeamInviteItem, TeamListData, TeamMemberItem } from '@/modules/members/member.types';

const navItems = [
  { icon: 'dashboard', label: 'Overview', href: '/onboarding', active: false },
  { icon: 'event', label: 'Events', href: '/events', active: false },
  { icon: 'check_circle', label: 'Tasks', href: '/tasks', active: false },
  { icon: 'payments', label: 'Expenses', href: '/expenses', active: false },
  { icon: 'storefront', label: 'Vendors', href: '/vendors', active: false },
  { icon: 'group', label: 'Guest Management', href: '/guests', active: false },
  { icon: 'mail', label: 'Invitations', href: '/invitations', active: false },
  { icon: 'language', label: 'Wedding Website', href: '/website', active: false },
  { icon: 'photo_library', label: 'Photo Gallery', href: '/gallery', active: false },
  { icon: 'live_tv', label: 'Live Streaming', href: '/live-streaming', active: false },
  { icon: 'diversity_3', label: 'Team Members', href: '/team', active: true },
] as const;

const expiryFormat = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function ConfirmRemoveMemberDialog({
  member,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  member: TeamMemberItem | null;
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
    if (member) {
      if (!dialog.open) dialog.showModal();
      cancelRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [member]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="remove-member-title"
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else onCancel();
      }}
      onClose={() => {
        if (!busy && member) onCancel();
      }}
      className="fixed inset-0 m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl border border-outline-variant bg-white p-6 text-on-surface shadow-dashboard backdrop:bg-primary/40"
    >
      <h2 id="remove-member-title" className="font-display text-headline-md text-primary">
        {member?.isSelf ? 'Leave this wedding team?' : `Remove ${member?.fullName}?`}
      </h2>
      <p className="mt-2 text-body-md text-on-surface-variant">
        {member?.isSelf
          ? 'You will lose access immediately and be signed out of all open sessions. Your assigned tasks will be unassigned, and shared wedding records stay intact.'
          : 'They will lose access immediately, including in any open sessions. Their assigned tasks will be unassigned, and shared wedding records stay intact.'}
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
          {busy
            ? member?.isSelf
              ? 'Leaving…'
              : 'Removing…'
            : member?.isSelf
              ? 'Leave wedding'
              : 'Remove member'}
        </button>
      </div>
    </dialog>
  );
}

export function TeamView({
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
  initialData: TeamListData;
  localOnly: boolean;
  showDayMode?: boolean;
}) {
  const [members, setMembers] = useState(initialData.members);
  const [invites, setInvites] = useState(initialData.invites);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [removing, setRemoving] = useState<TeamMemberItem | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [pageError, setPageError] = useState('');

  const organiserCount = members.filter((member) => member.role === 'ORGANISER').length;
  const canManage = initialData.canManageTeam && !localOnly;

  function handleInviteCreated(created: TeamInviteItem) {
    setInvites((current) => [
      created,
      ...current.filter((item) => item.recipientEmail !== created.recipientEmail),
    ]);
    setFeedback(`Invite created for ${created.recipientEmail}.`);
  }

  async function handleRevoke(invite: TeamInviteItem) {
    if (revokingId) return;
    setRevokingId(invite.id);
    setPageError('');
    setFeedback('');
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch(`/api/v1/team/invites/${invite.id}`, {
        method: 'DELETE',
        headers: { 'x-csrf-token': csrf },
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        setPageError(payload.error?.message ?? 'Could not revoke the invite.');
        return;
      }
      setInvites((current) => current.filter((item) => item.id !== invite.id));
      setFeedback(`Revoked invite for ${invite.recipientEmail}.`);
    } catch {
      setPageError('Connection failed while revoking the invite.');
    } finally {
      setRevokingId(null);
    }
  }

  async function confirmRemoveMember() {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    setRemoveError('');
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch(`/api/v1/members/${removing.id}`, {
        method: 'DELETE',
        headers: { 'x-csrf-token': csrf },
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        setRemoveError(payload.error?.message ?? 'Could not remove this team member.');
        return;
      }
      if (removing.isSelf) {
        notifySessionChange();
        window.location.replace('/login');
        return;
      }
      const removedName = removing.fullName;
      setMembers((current) => current.filter((item) => item.id !== removing.id));
      setRemoving(null);
      setRemoveError('');
      setFeedback(`Removed ${removedName} from the wedding team.`);
    } catch {
      setRemoveError('Connection failed while removing the member.');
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
            <h1 className="text-headline-sm font-bold tracking-tight">Team Members</h1>
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {canManage && (
              <button
                type="button"
                onClick={() => setInviteOpen(true)}
                className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary"
              >
                + <span className="max-[420px]:sr-only">Invite member</span>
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
              <h2 className="font-display text-headline-lg text-primary">Wedding team</h2>
              <p className="mt-1 text-body-md text-on-surface-variant">
                Both families share one wedding workspace. Guests follow private links without
                signing up.
              </p>
            </div>
            {!localOnly && (
              <div className="flex flex-wrap gap-2 text-label-md">
                <span className="rounded-full border border-outline-variant bg-white px-3 py-1 text-primary">
                  {members.length} {members.length === 1 ? 'member' : 'members'}
                </span>
                <span className="rounded-full bg-secondary-container/70 px-3 py-1 text-primary">
                  {organiserCount} {organiserCount === 1 ? 'Organiser' : 'Organisers'}
                </span>
              </div>
            )}
          </div>

          {localOnly ? (
            <div
              role="note"
              className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-4 text-body-sm text-on-tertiary-fixed"
            >
              You are signed in with a local auto-login draft account. Team invitations require a
              verified account with a saved wedding workspace.
            </div>
          ) : (
            <>
              {!canManage && (
                <div
                  role="note"
                  className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-4 text-body-sm text-on-tertiary-fixed"
                >
                  Only Organisers can invite or remove team members after the couple joins.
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

              <section aria-labelledby="active-members-heading" className="space-y-3">
                <h3 id="active-members-heading" className="text-title-md text-primary">
                  Active team
                </h3>
                <ul className="divide-y divide-outline-variant/60 overflow-hidden rounded-2xl border border-outline-variant bg-white shadow-ambient">
                  {members.map((member) => {
                    const isLastOrganiser = member.role === 'ORGANISER' && organiserCount <= 1;
                    const isOnlyMember = members.length <= 1;
                    const canRemoveThis = canManage && !isLastOrganiser && !isOnlyMember;

                    return (
                      <li
                        key={member.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary-container text-label-lg text-primary">
                            {member.fullName.slice(0, 1).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-body-md font-semibold text-primary">
                              {member.fullName}{' '}
                              {member.isSelf && (
                                <span className="text-body-sm font-normal text-on-surface-variant">
                                  (You)
                                </span>
                              )}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-label-sm ${
                                  member.role === 'ORGANISER'
                                    ? 'bg-secondary-container/70 text-primary'
                                    : 'bg-tertiary-fixed/50 text-on-tertiary-fixed'
                                }`}
                              >
                                {member.role === 'ORGANISER' ? 'Organiser' : 'Admin'}
                              </span>
                              {isLastOrganiser && (
                                <span className="text-label-sm text-on-surface-variant">
                                  Protected last Organiser
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {canRemoveThis && (
                          <button
                            type="button"
                            onClick={() => {
                              setRemoveError('');
                              setRemoving(member);
                            }}
                            className="min-h-9 cursor-pointer rounded-xl px-3 py-1.5 text-label-md text-error hover:bg-error-container/50"
                          >
                            Remove
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>

              {canManage && (
                <section aria-labelledby="pending-invites-heading" className="space-y-3">
                  <h3 id="pending-invites-heading" className="text-title-md text-primary">
                    Pending invitations
                  </h3>
                  {invites.length === 0 ? (
                    <p className="rounded-2xl border border-outline-variant bg-white p-5 text-body-sm text-on-surface-variant">
                      No pending team invitations. Invite your partner or a family helper to plan
                      together.
                    </p>
                  ) : (
                    <ul className="divide-y divide-outline-variant/60 overflow-hidden rounded-2xl border border-outline-variant bg-white shadow-ambient">
                      {invites.map((invite) => (
                        <li
                          key={invite.id}
                          className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="truncate text-body-md font-medium text-primary">
                              {invite.recipientEmail}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-label-sm text-on-surface-variant">
                              <span className="rounded-full bg-surface-container-low px-2.5 py-0.5 text-primary">
                                {invite.invitedRole === 'ORGANISER' ? 'Organiser' : 'Admin'}
                              </span>
                              <span>Expires {expiryFormat.format(new Date(invite.expiresAt))}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={revokingId === invite.id}
                            onClick={() => handleRevoke(invite)}
                            className="min-h-9 cursor-pointer rounded-xl border border-outline-variant px-3 py-1.5 text-label-md text-error hover:bg-error-container/40 disabled:opacity-50"
                          >
                            {revokingId === invite.id ? 'Revoking…' : 'Revoke'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </>
          )}
        </main>
      </div>

      {canManage && (
        <InviteMemberDrawer
          open={inviteOpen}
          onClose={() => setInviteOpen(false)}
          onCreated={handleInviteCreated}
        />
      )}

      <ConfirmRemoveMemberDialog
        member={removing}
        busy={removeBusy}
        error={removeError}
        onCancel={() => {
          setRemoving(null);
          setRemoveError('');
        }}
        onConfirm={confirmRemoveMember}
      />
    </div>
  );
}
