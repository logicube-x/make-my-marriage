'use client';

import Link from 'next/link';
import { AdminDayModeLink } from '@/components/admin-day-mode-link';
import { AvatarBadge } from '@/components/avatar-badge';
import { LiveStreamIcon } from '@/components/live-stream-icon';
import { LogoutButton } from '@/modules/auth/components/logout-button';

const navItems = [
  { icon: 'dashboard', label: 'Overview', href: '/onboarding' },
  { icon: 'event', label: 'Events', href: '/events' },
  { icon: 'check_circle', label: 'Tasks', href: '/tasks' },
  { icon: 'payments', label: 'Expenses', href: '/expenses' },
  { icon: 'storefront', label: 'Vendors', href: '/vendors' },
  { icon: 'group', label: 'Guest Management', href: '/guests' },
  { icon: 'mail', label: 'Invitations', href: '/invitations' },
  { icon: 'language', label: 'Wedding Website', href: '/website' },
  { icon: 'photo_library', label: 'Photo Gallery', href: '/gallery', active: true },
  { icon: 'live_tv', label: 'Live Streaming', href: '/live-streaming' },
  { icon: 'diversity_3', label: 'Team Members', href: '/team' },
] as const;

export function GalleryShell({
  title,
  fullName,
  weddingName,
  weddingDateLabel,
  initials,
  weddingAvatarUrl,
  userAvatarUrl,
  showDayMode,
  headerActions,
  children,
}: {
  title: string;
  fullName: string;
  weddingName: string;
  weddingDateLabel: string;
  initials: string;
  weddingAvatarUrl?: string | null | undefined;
  userAvatarUrl?: string | null | undefined;
  showDayMode: boolean;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}) {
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
          {navItems.map((item) => {
            const active = 'active' in item && item.active;
            return (
              <Link
                key={item.label}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-2 rounded-lg p-2 ${
                  active
                    ? 'bg-secondary-container text-primary'
                    : 'text-on-surface-variant hover:bg-surface-container-low'
                }`}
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
            );
          })}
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
        <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant bg-white px-4 py-3 shadow-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/onboarding"
              className="inline-flex min-h-10 shrink-0 items-center text-label-lg text-primary-container hover:underline lg:hidden"
            >
              ← Overview
            </Link>
            <span className="truncate text-headline-sm font-bold tracking-tight">{title}</span>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2 sm:gap-3">
            {headerActions}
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

        <main className="mx-auto flex w-full max-w-[1088px] flex-1 flex-col gap-6 p-4 pb-12 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
