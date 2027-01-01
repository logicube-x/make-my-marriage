'use client';

import Link from 'next/link';
import { AdminDayModeLink } from '@/components/admin-day-mode-link';
import { AvatarBadge } from '@/components/avatar-badge';
import { LiveStreamIcon } from '@/components/live-stream-icon';
import { useEffect, useRef, useState } from 'react';
import { ShareLinkActions } from '@/components/share-link-actions';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import type { StreamAdminData, StreamLinkMeta } from '@/modules/site/site.types';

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
  { icon: 'live_tv', label: 'Live Streaming', href: '/live-streaming', active: true },
  { icon: 'diversity_3', label: 'Team Members', href: '/team', active: false },
] as const;

function StreamLinkDialog({ watchUrl, onClose }: { watchUrl: string | null; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (watchUrl) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [watchUrl]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="stream-link-dialog-title"
      onCancel={onClose}
      onClose={() => {
        if (watchUrl) onClose();
      }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[min(32rem,calc(100%-2rem))] overflow-y-auto rounded-2xl border border-outline-variant bg-white p-6 text-on-surface shadow-dashboard backdrop:bg-primary/40"
    >
      <h2 id="stream-link-dialog-title" className="font-display text-headline-md text-primary">
        Stream-only guest link
      </h2>
      <p className="mt-2 rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-3 text-body-sm text-on-tertiary-fixed">
        This link opens only the live stream button — never the schedule, RSVPs, or draft website.
        Copy it now; it will not be shown again.
      </p>
      <input
        type="text"
        readOnly
        value={watchUrl ?? ''}
        onFocus={(e) => e.currentTarget.select()}
        className="mt-4 min-h-11 w-full rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2 text-body-sm"
      />
      <div className="mt-5 space-y-4">
        {watchUrl && (
          <ShareLinkActions
            url={watchUrl}
            whatsAppMessage="Watch our wedding live! Open this private stream link:"
            qrTitle="Watch Wedding Live"
            qrSubtitle="Scan with your phone camera to join the live wedding stream."
            filenamePrefix="wedding-livestream"
          />
        )}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 cursor-pointer rounded-xl border border-outline-variant px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low"
          >
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function LiveStreamingView({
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
  initialData: StreamAdminData;
  localOnly: boolean;
  showDayMode?: boolean;
}) {
  const [stream, setStream] = useState<StreamAdminData>(initialData);
  const [urlInput, setUrlInput] = useState(initialData.watchUrl ?? '');
  const [enabled, setEnabled] = useState(initialData.enabled);
  const [saving, setSaving] = useState(false);
  const [creatingLink, setCreatingLink] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving || localOnly) return;
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch('/api/v1/stream', {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify({ url: urlInput.trim(), enabled }),
      });
      const json = (await response.json().catch(() => ({}))) as {
        data?: StreamAdminData;
        error?: { message?: string };
      };
      if (!response.ok || !json.data) {
        setError(json.error?.message ?? 'Could not save live stream settings.');
        return;
      }
      setStream(json.data);
      setUrlInput(json.data.watchUrl ?? '');
      setEnabled(json.data.enabled);
      setFeedback(
        json.data.enabled
          ? 'Live stream saved and visible to invited viewers.'
          : 'Live stream settings saved. Watch live is currently hidden.',
      );
    } catch {
      setError('Connection failed while saving stream settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateLink() {
    if (creatingLink || localOnly) return;
    setCreatingLink(true);
    setError('');
    setFeedback('');
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch('/api/v1/links', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify({ kind: 'STREAM', expiresInDays: 30 }),
      });
      const json = (await response.json().catch(() => ({}))) as {
        data?: { link: StreamLinkMeta; watchUrl: string };
        error?: { message?: string };
      };
      if (!response.ok || !json.data) {
        setError(json.error?.message ?? 'Could not create stream link.');
        return;
      }
      setStream((current) => ({ ...current, links: [json.data!.link, ...current.links] }));
      setCreatedUrl(json.data.watchUrl);
    } catch {
      setError('Connection failed while creating the stream link.');
    } finally {
      setCreatingLink(false);
    }
  }

  async function handleRevoke(linkId: string) {
    if (revokingId || localOnly) return;
    setRevokingId(linkId);
    setError('');
    setFeedback('');
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch(`/api/v1/links/${linkId}`, {
        method: 'DELETE',
        headers: {
          'x-csrf-token': csrf,
        },
      });
      if (!response.ok) {
        const json = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
        setError(json.error?.message ?? 'Could not revoke this stream link.');
        return;
      }
      const revokedAt = new Date().toISOString();
      setStream((current) => ({
        ...current,
        links: current.links.map((item) =>
          item.id === linkId ? { ...item, revokedAt, active: false } : item,
        ),
      }));
      setFeedback('Stream link revoked. Open sessions using it are denied immediately.');
    } catch {
      setError('Connection failed while revoking the stream link.');
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <div className="flex min-h-dvh bg-surface text-body-md text-on-surface">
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

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 border-b border-outline-variant bg-white px-4 py-3 shadow-sm sm:px-6">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Link
                href="/onboarding"
                className="inline-flex min-h-10 shrink-0 items-center text-label-lg text-primary-container hover:underline lg:hidden"
              >
                ← Overview
              </Link>
              <h1 className="truncate font-display text-headline-md text-primary">
                Live Streaming
              </h1>
            </div>
            <div className="flex items-center gap-3">
              <AvatarBadge
                src={userAvatarUrl}
                alt="My account"
                fallback={fullName.slice(0, 1).toUpperCase()}
                size="sm"
                href="/account"
                title="My account"
                className="hidden sm:grid"
              />
              <LogoutButton compact />
            </div>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 pb-10 sm:p-6 lg:p-8">
          <p className="text-body-md text-on-surface-variant">
            Share an Unlisted YouTube Live link with invited guests. No chat or reactions are shown
            inside the app.
          </p>

          {localOnly && (
            <div className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-4 text-body-sm text-on-tertiary-fixed">
              You are signed in with a local draft account. Configure live streaming using a
              verified account with a saved wedding workspace.
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-error/30 bg-error-container/70 px-4 py-3 text-body-sm text-on-error-container"
            >
              {error}
            </p>
          )}

          {feedback && (
            <p
              role="status"
              className="rounded-xl border border-primary-fixed bg-secondary-container/60 px-4 py-3 text-body-sm text-primary"
            >
              {feedback}
            </p>
          )}

          <form
            noValidate
            onSubmit={handleSave}
            className="space-y-5 rounded-2xl border border-outline-variant bg-white p-5 sm:p-6"
          >
            <div>
              <label htmlFor="stream-url" className="block text-label-lg text-primary">
                Unlisted YouTube Live URL
              </label>
              <input
                id="stream-url"
                type="url"
                value={urlInput}
                disabled={localOnly || saving}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setError('');
                }}
                placeholder="https://www.youtube.com/live/..."
                className="mt-2 min-h-11 w-full rounded-xl border border-outline-variant bg-white px-3.5 py-2 text-body-md focus:border-primary-container focus:outline-none disabled:opacity-60"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={enabled}
                disabled={localOnly || saving}
                onChange={(e) => setEnabled(e.target.checked)}
                className="size-5 accent-primary-container"
              />
              <span className="text-body-md font-medium text-primary">
                Show Watch live button to invited guests
              </span>
            </label>

            {stream.youtubeId && stream.watchUrl && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-low p-4">
                <div>
                  <p className="text-label-sm text-on-surface-variant">Saved YouTube video ID</p>
                  <p className="font-mono text-body-md font-semibold text-primary">
                    {stream.youtubeId}
                  </p>
                </div>
                <a
                  href={stream.watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center rounded-xl border border-outline-variant bg-white px-3.5 py-2 text-label-md text-primary hover:bg-surface-container-low"
                >
                  Open on YouTube ↗
                </a>
              </div>
            )}

            <div className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-4 text-body-sm text-on-tertiary-fixed">
              Viewers can forward an Unlisted YouTube link. Hiding the Watch live button only
              removes it from the app—change visibility in YouTube to restrict further viewing.
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={localOnly || saving}
                className="min-h-11 cursor-pointer rounded-xl bg-primary-container px-5 py-2 text-label-lg text-white hover:bg-primary disabled:opacity-60"
              >
                {saving ? 'Saving…' : 'Save stream settings'}
              </button>
            </div>
          </form>

          <section className="space-y-4 rounded-2xl border border-outline-variant bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-title-md text-primary">Stream-only guest links</h2>
                <p className="mt-1 text-body-sm text-on-surface-variant">
                  For guests who only need to watch the stream without seeing schedules or RSVPs.
                </p>
              </div>
              <button
                type="button"
                disabled={localOnly || creatingLink}
                onClick={() => void handleCreateLink()}
                className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary disabled:opacity-60"
              >
                {creatingLink ? 'Creating…' : 'Create stream link'}
              </button>
            </div>

            {stream.links.length === 0 ? (
              <p className="rounded-xl border border-outline-variant/70 bg-surface-container-low p-4 text-body-sm text-on-surface-variant">
                No stream-only links created yet. Invited families with a household link also see
                Watch live automatically when enabled.
              </p>
            ) : (
              <ul className="divide-y divide-outline-variant/60">
                {stream.links.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-body-sm"
                  >
                    <div>
                      <p className="font-medium text-primary">
                        Stream link{' '}
                        <span
                          className={`ml-2 inline-block rounded-full px-2 py-0.5 text-label-sm ${
                            item.active
                              ? 'bg-secondary-container/70 text-primary'
                              : 'bg-surface-container-high text-on-surface-variant'
                          }`}
                        >
                          {item.active ? 'Active' : item.revokedAt ? 'Revoked' : 'Expired'}
                        </span>
                      </p>
                      <p className="mt-0.5 text-on-surface-variant">
                        Created{' '}
                        {new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(
                          new Date(item.createdAt),
                        )}
                        {' · '}
                        Expires{' '}
                        {new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(
                          new Date(item.expiresAt),
                        )}
                      </p>
                    </div>
                    {item.active && (
                      <button
                        type="button"
                        disabled={revokingId === item.id}
                        onClick={() => void handleRevoke(item.id)}
                        className="min-h-9 cursor-pointer rounded-xl border border-outline-variant px-3.5 py-1.5 text-label-md text-error hover:bg-error-container/40 disabled:opacity-50"
                      >
                        {revokingId === item.id ? 'Revoking…' : 'Revoke'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      </div>

      <StreamLinkDialog watchUrl={createdUrl} onClose={() => setCreatedUrl(null)} />
    </div>
  );
}
