'use client';

import Link from 'next/link';
import { AdminDayModeLink } from '@/components/admin-day-mode-link';
import { AvatarBadge } from '@/components/avatar-badge';
import { LiveStreamIcon } from '@/components/live-stream-icon';
import { useState } from 'react';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { teamCsrfToken } from '@/modules/events/components/event-drawer';
import { formatEventDate } from '@/modules/events/event-time';
import { siteTemplateMeta, siteThemeMeta } from '@/modules/site/site-themes';
import {
  siteTemplates,
  siteThemes,
  type SiteAdminData,
  type SiteHeroOption,
  type SiteTemplateKey,
  type SiteThemeKey,
} from '@/modules/site/site.types';

const navItems = [
  { icon: 'dashboard', label: 'Overview', href: '/onboarding', active: false },
  { icon: 'event', label: 'Events', href: '/events', active: false },
  { icon: 'check_circle', label: 'Tasks', href: '/tasks', active: false },
  { icon: 'payments', label: 'Expenses', href: '/expenses', active: false },
  { icon: 'storefront', label: 'Vendors', href: '/vendors', active: false },
  { icon: 'group', label: 'Guest Management', href: '/guests', active: false },
  { icon: 'mail', label: 'Invitations', href: '/invitations', active: false },
  { icon: 'language', label: 'Wedding Website', href: '/website', active: true },
  { icon: 'photo_library', label: 'Photo Gallery', href: '/gallery', active: false },
  { icon: 'live_tv', label: 'Live Streaming', href: '/live-streaming', active: false },
  { icon: 'diversity_3', label: 'Team Members', href: '/team', active: false },
] as const;

function slugFromCouple(bride: string, groom: string) {
  const joined = [bride, groom]
    .map((part) => part.trim())
    .filter(Boolean)
    .join('-and-');
  const slug = joined
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug.length >= 3 ? slug : 'our-wedding';
}

export function WebsiteEditorView({
  fullName,
  weddingName,
  weddingDateLabel,
  initials,
  weddingAvatarUrl,
  userAvatarUrl,
  initialData,
  heroOptions,
  localOnly,
  showDayMode = false,
}: {
  fullName: string;
  weddingName: string;
  weddingDateLabel: string;
  initials: string;
  weddingAvatarUrl?: string | null;
  userAvatarUrl?: string | null;
  initialData: SiteAdminData;
  heroOptions: SiteHeroOption[];
  localOnly: boolean;
  showDayMode?: boolean;
}) {
  const [site, setSite] = useState<SiteAdminData>(initialData);
  const initialDraft = initialData.draft;
  const [slug, setSlug] = useState(
    initialData.slug ??
      slugFromCouple(
        initialData.defaultCouple.brideName ?? '',
        initialData.defaultCouple.groomName ?? '',
      ),
  );
  const [templateKey, setTemplateKey] = useState<SiteTemplateKey>(
    initialDraft?.templateKey ?? 'classic',
  );
  const [theme, setTheme] = useState<SiteThemeKey>(initialDraft?.theme ?? 'forest');
  const [brideName, setBrideName] = useState(
    initialDraft?.couple.brideName ?? initialData.defaultCouple.brideName ?? '',
  );
  const [groomName, setGroomName] = useState(
    initialDraft?.couple.groomName ?? initialData.defaultCouple.groomName ?? '',
  );
  const [intro, setIntro] = useState(initialDraft?.intro ?? '');
  const [thankYou, setThankYou] = useState(initialDraft?.thankYou ?? '');
  const [heroKey, setHeroKey] = useState(initialDraft?.heroKey ?? '');
  const [heroPreviewUrl, setHeroPreviewUrl] = useState(initialData.draftHeroUrl ?? '');

  const [busy, setBusy] = useState<'save' | 'publish' | 'refresh' | null>(null);
  const [conflict, setConflict] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const themeStyle = siteThemeMeta[theme];
  const templateStyle = siteTemplateMeta[templateKey];
  const previewCouple = [brideName.trim(), groomName.trim()].filter(Boolean).join(' & ');

  const statusPill = site.publishedAt
    ? site.hasUnpublishedChanges
      ? { label: 'Unpublished changes', className: 'bg-tertiary-fixed/70 text-on-tertiary-fixed' }
      : { label: 'Published', className: 'bg-secondary-container/80 text-primary' }
    : site.draft
      ? { label: 'Draft saved', className: 'bg-surface-container-high text-on-surface-variant' }
      : { label: 'Not saved yet', className: 'bg-surface-container-high text-on-surface-variant' };

  async function refreshLatest() {
    setBusy('refresh');
    try {
      const response = await fetch('/api/v1/site', { cache: 'no-store' });
      if (!response.ok) {
        setError('Could not refresh website settings.');
        return;
      }
      const json = (await response.json()) as { data?: SiteAdminData };
      if (!json.data) {
        setError('Could not refresh website settings.');
        return;
      }
      setSite(json.data);
      const latestDraft = json.data.draft;
      if (json.data.slug) setSlug(json.data.slug);
      if (latestDraft) {
        setTemplateKey(latestDraft.templateKey);
        setTheme(latestDraft.theme);
        setBrideName(latestDraft.couple.brideName ?? '');
        setGroomName(latestDraft.couple.groomName ?? '');
        setIntro(latestDraft.intro ?? '');
        setThankYou(latestDraft.thankYou ?? '');
        setHeroKey(latestDraft.heroKey ?? '');
        setHeroPreviewUrl(json.data.draftHeroUrl ?? '');
      }
      setConflict(false);
      setError('');
      setFeedback('Loaded the latest saved website settings.');
    } catch {
      setError('Connection failed while refreshing website settings.');
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveDraft(): Promise<SiteAdminData | null> {
    if (busy || localOnly) return null;
    setBusy('save');
    setError('');
    setFeedback('');
    setConflict(false);
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch('/api/v1/site', {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify({
          rev: site.rev,
          slug: slug.trim().toLowerCase(),
          draft: {
            templateKey,
            theme,
            couple: {
              brideName: brideName.trim(),
              groomName: groomName.trim(),
            },
            intro: intro.trim(),
            thankYou: thankYou.trim(),
            ...(heroKey ? { heroKey } : { heroKey: '' }),
          },
        }),
      });
      const json = (await response.json().catch(() => ({}))) as {
        data?: SiteAdminData;
        error?: { code?: string; message?: string };
      };
      if (!response.ok || !json.data) {
        if (response.status === 409 && json.error?.code === 'REV_CONFLICT') {
          setConflict(true);
        }
        setError(json.error?.message ?? 'Could not save website draft.');
        return null;
      }
      setSite(json.data);
      if (json.data.slug) setSlug(json.data.slug);
      setHeroPreviewUrl(json.data.draftHeroUrl ?? '');
      setFeedback('Draft saved.');
      return json.data;
    } catch {
      setError('Connection failed while saving the draft.');
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function handlePublish() {
    if (busy || localOnly) return;
    // Save current edits first so Publish always snapshots what the user sees.
    const latest = await handleSaveDraft();
    if (!latest) return;

    setBusy('publish');
    setError('');
    setConflict(false);
    try {
      const csrf = await teamCsrfToken();
      const response = await fetch('/api/v1/site/publish', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrf,
        },
        body: JSON.stringify({ rev: latest.rev }),
      });
      const json = (await response.json().catch(() => ({}))) as {
        data?: SiteAdminData;
        error?: { code?: string; message?: string };
      };
      if (!response.ok || !json.data) {
        if (response.status === 409) setConflict(true);
        setError(json.error?.message ?? 'Could not publish website.');
        return;
      }
      setSite(json.data);
      setFeedback('Wedding website published. Invited families see this update immediately.');
    } catch {
      setError('Connection failed while publishing the website.');
    } finally {
      setBusy(null);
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
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <Link
                href="/onboarding"
                className="inline-flex min-h-10 shrink-0 items-center text-label-lg text-primary-container hover:underline lg:hidden"
              >
                ← Overview
              </Link>
              <h1 className="font-display text-headline-md text-primary">Wedding Website</h1>
              <span className={`rounded-full px-2.5 py-0.5 text-label-sm ${statusPill.className}`}>
                {statusPill.label}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <button
                type="button"
                disabled={Boolean(busy) || localOnly}
                onClick={() => void handleSaveDraft()}
                className="min-h-10 cursor-pointer rounded-xl border border-outline-variant bg-white px-4 py-2 text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-50"
              >
                {busy === 'save' ? 'Saving…' : 'Save draft'}
              </button>
              <button
                type="button"
                disabled={Boolean(busy) || localOnly}
                onClick={() => void handlePublish()}
                className="min-h-10 cursor-pointer rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary disabled:opacity-50"
              >
                {busy === 'publish' ? 'Publishing…' : 'Publish website'}
              </button>
              <AvatarBadge
                src={userAvatarUrl}
                alt="My account"
                fallback={fullName.slice(0, 1).toUpperCase()}
                size="sm"
                href="/account"
                title="My account"
                className="hidden sm:grid"
              />
              <div className="hidden sm:block">
                <LogoutButton compact />
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-5 p-4 pb-10 sm:p-6 lg:p-8">
          {localOnly && (
            <div className="rounded-xl border border-tertiary-fixed-dim bg-tertiary-fixed/40 p-4 text-body-sm text-on-tertiary-fixed">
              You are signed in with a local draft account. Save and publish your wedding website
              using a verified account with a saved wedding workspace.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/30 bg-error-container/70 px-4 py-3 text-body-sm text-on-error-container"
            >
              <span>{error}</span>
              {conflict && (
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => void refreshLatest()}
                  className="min-h-9 cursor-pointer rounded-xl bg-white px-3.5 py-1.5 text-label-md font-semibold text-primary hover:bg-surface-container-low"
                >
                  Refresh latest
                </button>
              )}
            </div>
          )}

          {feedback && (
            <p
              role="status"
              className="rounded-xl border border-primary-fixed bg-secondary-container/60 px-4 py-3 text-body-sm text-primary"
            >
              {feedback}
            </p>
          )}

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
            {/* Left column: Editor form */}
            <section className="space-y-5 rounded-2xl border border-outline-variant bg-white p-5 sm:p-6">
              <div>
                <label htmlFor="site-slug" className="block text-label-lg text-primary">
                  Website slug
                </label>
                <input
                  id="site-slug"
                  type="text"
                  value={slug}
                  disabled={localOnly || Boolean(busy)}
                  onChange={(e) => {
                    setSlug(e.target.value);
                    setError('');
                  }}
                  placeholder="riya-and-kabir"
                  className="mt-2 min-h-11 w-full rounded-xl border border-outline-variant bg-surface-container-low/40 px-3.5 py-2 text-body-md text-on-surface focus:border-primary-container focus:outline-none disabled:opacity-60"
                />
                <p className="mt-1.5 text-body-sm text-on-surface-variant">
                  Identifies your page; guests still need a private invitation link to view it.
                </p>
              </div>

              <div>
                <p className="text-label-lg text-primary">Template</p>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {siteTemplates.map((key) => {
                    const meta = siteTemplateMeta[key];
                    const selected = templateKey === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={localOnly || Boolean(busy)}
                        aria-pressed={selected}
                        onClick={() => setTemplateKey(key)}
                        className={`cursor-pointer rounded-xl border p-3 text-left transition-colors disabled:opacity-60 ${
                          selected
                            ? 'border-primary-container bg-secondary-container/40 text-primary'
                            : 'border-outline-variant bg-white text-on-surface hover:bg-surface-container-low'
                        }`}
                      >
                        <p className="text-label-lg font-semibold">{meta.label}</p>
                        <p className="mt-0.5 text-body-sm text-on-surface-variant">
                          {meta.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-label-lg text-primary">Theme</p>
                <div className="mt-2 flex flex-wrap gap-2.5">
                  {siteThemes.map((key) => {
                    const meta = siteThemeMeta[key];
                    const selected = theme === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={localOnly || Boolean(busy)}
                        aria-pressed={selected}
                        onClick={() => setTheme(key)}
                        className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-label-md transition-colors disabled:opacity-60 ${
                          selected
                            ? 'border-primary-container bg-secondary-container/40 font-semibold text-primary'
                            : 'border-outline-variant bg-white text-on-surface-variant hover:bg-surface-container-low'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`size-3.5 rounded-full ${meta.swatchClass}`}
                        />
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="site-bride" className="block text-label-lg text-primary">
                    Bride display name
                  </label>
                  <input
                    id="site-bride"
                    type="text"
                    maxLength={100}
                    value={brideName}
                    disabled={localOnly || Boolean(busy)}
                    onChange={(e) => setBrideName(e.target.value)}
                    className="mt-2 min-h-11 w-full rounded-xl border border-outline-variant bg-white px-3.5 py-2 text-body-md focus:border-primary-container focus:outline-none disabled:opacity-60"
                  />
                </div>
                <div>
                  <label htmlFor="site-groom" className="block text-label-lg text-primary">
                    Groom display name
                  </label>
                  <input
                    id="site-groom"
                    type="text"
                    maxLength={100}
                    value={groomName}
                    disabled={localOnly || Boolean(busy)}
                    onChange={(e) => setGroomName(e.target.value)}
                    className="mt-2 min-h-11 w-full rounded-xl border border-outline-variant bg-white px-3.5 py-2 text-body-md focus:border-primary-container focus:outline-none disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="site-intro" className="block text-label-lg text-primary">
                  Welcome note
                </label>
                <textarea
                  id="site-intro"
                  rows={3}
                  maxLength={1000}
                  value={intro}
                  disabled={localOnly || Boolean(busy)}
                  onChange={(e) => setIntro(e.target.value)}
                  placeholder="We would love for you to celebrate our wedding with both families."
                  className="mt-2 w-full rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md focus:border-primary-container focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label htmlFor="site-thankyou" className="block text-label-lg text-primary">
                  Thank-you message
                </label>
                <textarea
                  id="site-thankyou"
                  rows={3}
                  maxLength={1000}
                  value={thankYou}
                  disabled={localOnly || Boolean(busy)}
                  onChange={(e) => setThankYou(e.target.value)}
                  placeholder="Thank you for celebrating with us and sharing your blessings."
                  className="mt-2 w-full rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-body-md focus:border-primary-container focus:outline-none disabled:opacity-60"
                />
              </div>

              <div className="space-y-3 rounded-xl border border-outline-variant/80 bg-surface-container-low p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-label-lg text-primary">Hero photo</p>
                    <p className="text-body-sm text-on-surface-variant">
                      Choose an approved photo from your Photo Gallery to feature on your website.
                    </p>
                  </div>
                  {heroKey && (
                    <button
                      type="button"
                      disabled={localOnly || Boolean(busy)}
                      onClick={() => {
                        setHeroKey('');
                        setHeroPreviewUrl('');
                      }}
                      className="min-h-9 cursor-pointer rounded-lg border border-outline-variant bg-white px-3 text-label-sm text-error hover:bg-error-container/40 disabled:opacity-50"
                    >
                      Remove photo
                    </button>
                  )}
                </div>

                {heroOptions.length === 0 ? (
                  <p className="text-body-sm text-on-surface-variant">
                    No approved gallery photos yet.{' '}
                    <Link href="/gallery" className="text-primary underline underline-offset-2">
                      Upload a photo in Photo Gallery
                    </Link>{' '}
                    to feature it here.
                  </p>
                ) : (
                  <ul
                    aria-label="Approved gallery photos"
                    className="grid grid-cols-3 gap-2 sm:grid-cols-4"
                  >
                    {heroOptions.map((option) => {
                      const selected = heroKey === option.imageKey;
                      return (
                        <li key={option.photoId}>
                          <button
                            type="button"
                            disabled={localOnly || Boolean(busy)}
                            aria-pressed={selected}
                            aria-label={`Select ${option.eventName} photo as hero`}
                            onClick={() => {
                              setHeroKey(option.imageKey);
                              setHeroPreviewUrl(option.thumbUrl);
                            }}
                            className={`relative block aspect-square w-full cursor-pointer overflow-hidden rounded-xl border-2 transition ${
                              selected
                                ? 'border-primary-container ring-2 ring-primary-container/30'
                                : 'border-transparent hover:border-outline'
                            }`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={option.thumbUrl}
                              alt={`${option.eventName} gallery photo`}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                            {selected && (
                              <span className="absolute right-1.5 bottom-1.5 rounded-full bg-primary-container px-2 py-0.5 text-[10px] font-semibold text-white">
                                Selected
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>

            {/* Right column: Live browser-frame preview */}
            <section aria-label="Website preview" className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-label-lg text-primary">Live draft preview</p>
                {site.publishedAt && (
                  <p className="text-body-sm text-on-surface-variant">
                    Last published{' '}
                    {new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(
                      new Date(site.publishedAt),
                    )}
                  </p>
                )}
              </div>

              <div className="overflow-hidden rounded-2xl border border-outline-variant bg-white shadow-dashboard">
                <div className="flex items-center gap-2 border-b border-outline-variant bg-surface-container-low px-4 py-2.5">
                  <span className="size-2.5 rounded-full bg-outline-variant" />
                  <span className="size-2.5 rounded-full bg-outline-variant" />
                  <span className="size-2.5 rounded-full bg-outline-variant" />
                  <span className="ml-2 truncate rounded-md bg-white px-2.5 py-0.5 text-body-sm text-on-surface-variant">
                    /invite · {slug || 'our-wedding'}
                  </span>
                </div>

                <div className="space-y-5 bg-surface p-5 sm:p-6">
                  <div
                    className={`overflow-hidden rounded-2xl shadow-sm ${themeStyle.headerClass} ${templateStyle.alignClass} ${
                      templateKey === 'royal' ? `border-2 ${themeStyle.frameClass}` : ''
                    }`}
                  >
                    {heroPreviewUrl && (
                      <div className="aspect-[16/9] w-full overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={heroPreviewUrl}
                          alt="Selected wedding hero"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <div className="p-6 sm:p-8">
                      <p
                        className={`text-label-sm tracking-widest uppercase ${themeStyle.eyebrowClass}`}
                      >
                        Wedding Invitation
                      </p>
                      <h2 className="mt-2 font-display text-headline-lg">
                        {previewCouple || 'Bride & Groom'}
                      </h2>
                      {site.weddingDate && (
                        <p className={`mt-1 text-body-md ${themeStyle.subtextClass}`}>
                          {formatEventDate(site.weddingDate)}
                        </p>
                      )}
                      <p
                        className={`mt-3 whitespace-pre-line text-body-sm ${themeStyle.subtextClass}`}
                      >
                        {intro.trim() || 'We would be honoured to celebrate with you.'}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-outline-variant bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-primary">Your invited schedule</p>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-label-sm ${themeStyle.accentPillClass}`}
                      >
                        Live sync
                      </span>
                    </div>
                    <p className="mt-1.5 text-body-sm text-on-surface-variant">
                      Each household sees only its invited functions. Live schedule and venue
                      updates appear automatically without republishing.
                    </p>
                  </div>

                  {thankYou.trim() && (
                    <div className="rounded-xl border border-outline-variant bg-white p-4">
                      <p className="text-label-sm font-semibold tracking-wider text-primary-container uppercase">
                        Thank you
                      </p>
                      <p className="mt-1.5 whitespace-pre-line text-body-sm text-on-surface-variant">
                        {thankYou.trim()}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
