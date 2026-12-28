'use client';

import { useEffect, useRef, useState } from 'react';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import type { TeamInviteItem, TeamRole } from '@/modules/members/member.types';

export function InviteMemberDrawer({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (invite: TeamInviteItem) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<TeamRole>('ADMIN');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdUrl, setCreatedUrl] = useState('');
  const [emailStatus, setEmailStatus] = useState<
    'sent' | 'failed' | 'unconfigured' | 'skipped' | null
  >(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setEmail('');
      setRole('ADMIN');
      setError('');
      setCreatedUrl('');
      setEmailStatus(null);
      setCopied(false);
      if (!dialog.open) dialog.showModal();
      window.setTimeout(() => emailRef.current?.focus(), 0);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError('');

    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setError('Enter the recipient email address.');
      emailRef.current?.focus();
      return;
    }

    setBusy(true);
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch('/api/v1/team/invites', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify({ email: trimmed, role }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        data?: {
          invite?: TeamInviteItem;
          inviteUrl?: string;
          emailStatus?: 'sent' | 'failed' | 'unconfigured' | 'skipped';
        };
        error?: { message?: string };
      };
      if (!response.ok || !payload.data?.invite || !payload.data.inviteUrl) {
        setError(payload.error?.message ?? 'Could not create the invitation.');
        return;
      }
      onCreated(payload.data.invite);
      setEmailStatus(payload.data.emailStatus ?? 'unconfigured');
      setCreatedUrl(payload.data.inviteUrl);
    } catch {
      setError('Connection failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(createdUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="invite-member-title"
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else onClose();
      }}
      onClose={onClose}
      className="fixed inset-0 m-auto max-h-[92dvh] w-[min(34rem,calc(100%-1.5rem))] overflow-y-auto rounded-2xl border border-outline-variant bg-surface p-0 text-on-surface shadow-dashboard backdrop:bg-primary/40 sm:mr-0 sm:ml-auto sm:h-dvh sm:max-h-dvh sm:w-[min(32rem,100%)] sm:rounded-r-none"
    >
      <div className="flex min-h-full flex-col">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-outline-variant bg-white px-5 py-4 sm:px-6">
          <div>
            <p className="text-label-sm tracking-wider text-secondary uppercase">Team invitation</p>
            <h2 id="invite-member-title" className="font-display text-headline-md text-primary">
              Invite family member
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="grid size-10 cursor-pointer place-items-center rounded-xl border border-outline-variant text-on-surface-variant hover:bg-surface-container-low disabled:opacity-50"
          >
            <span aria-hidden="true" className="symbol text-[20px]">
              close
            </span>
          </button>
        </div>

        {createdUrl ? (
          <div className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
            {emailStatus === 'sent' ? (
              <div className="rounded-xl border border-secondary-fixed-dim bg-secondary-container/40 p-4 text-body-sm text-primary">
                <strong>Invitation emailed!</strong> We sent a one-time invitation email to{' '}
                <strong>{email.trim().toLowerCase()}</strong>. You can also copy the backup link
                below before closing this panel.
              </div>
            ) : emailStatus === 'failed' ? (
              <div
                role="alert"
                className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/50 p-4 text-body-sm text-on-tertiary-fixed"
              >
                <strong>Invite created, but the email could not be sent.</strong> Share this
                one-time link directly with <strong>{email.trim().toLowerCase()}</strong>. It
                expires in 7 days and will not be shown again after closing this panel.
              </div>
            ) : (
              <div className="rounded-xl border border-secondary-fixed-dim bg-secondary-container/40 p-4 text-body-sm text-primary">
                <strong>Invitation created.</strong> Share this one-time link directly with{' '}
                <strong>{email.trim().toLowerCase()}</strong>. It expires in 7 days and will not be
                shown again after closing this panel.
              </div>
            )}
            <label className="flex flex-col gap-1.5">
              <span className="text-label-lg text-primary">Private invitation link</span>
              <input
                type="text"
                readOnly
                value={createdUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="min-h-11 rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-sm text-on-surface"
              />
            </label>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={copyLink}
                className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary"
              >
                {copied ? 'Copied!' : 'Copy link'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-white px-5 py-2.5 text-label-lg text-primary hover:bg-surface-container-low"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
            {error && (
              <p
                role="alert"
                className="rounded-xl border border-error/30 bg-error-container/60 p-3.5 text-body-sm text-on-error-container"
              >
                {error}
              </p>
            )}

            <fieldset disabled={busy} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-label-lg text-primary">
                  Verified email address <span className="text-error">*</span>
                </span>
                <input
                  ref={emailRef}
                  type="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="partner@example.com"
                  className="min-h-11 rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md outline-none focus:border-primary-container"
                />
                <span className="text-body-sm text-on-surface-variant">
                  Only the account signed in with this exact email can accept the invite.
                </span>
              </label>

              <fieldset className="flex flex-col gap-2.5">
                <legend className="text-label-lg text-primary">Role</legend>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-outline-variant bg-white p-3.5">
                  <input
                    type="radio"
                    name="role"
                    value="ORGANISER"
                    checked={role === 'ORGANISER'}
                    onChange={() => setRole('ORGANISER')}
                    className="mt-1 size-4 accent-primary-container"
                  />
                  <span>
                    <span className="block text-label-lg text-primary">Organiser</span>
                    <span className="block text-body-sm text-on-surface-variant">
                      For the couple. Manages planning, invitations, expenses, and team membership.
                      Cannot use Wedding Day Mode.
                    </span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-outline-variant bg-white p-3.5">
                  <input
                    type="radio"
                    name="role"
                    value="ADMIN"
                    checked={role === 'ADMIN'}
                    onChange={() => setRole('ADMIN')}
                    className="mt-1 size-4 accent-primary-container"
                  />
                  <span>
                    <span className="block text-label-lg text-primary">Admin</span>
                    <span className="block text-body-sm text-on-surface-variant">
                      For trusted family helpers. Manages planning and operates Wedding Day Mode.
                      Cannot manage the team once an Organiser joins.
                    </span>
                  </span>
                </label>
              </fieldset>
            </fieldset>

            <div className="mt-auto flex flex-wrap justify-end gap-3 border-t border-outline-variant pt-4">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="min-h-11 cursor-pointer rounded-xl border border-outline-variant bg-white px-5 py-2.5 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2.5 text-label-lg text-white hover:bg-primary disabled:opacity-60"
              >
                {busy ? 'Sending invite…' : 'Send invite'}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
