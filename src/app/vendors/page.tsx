import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { AdminDayModeLink } from '@/components/admin-day-mode-link';
import { AvatarBadge } from '@/components/avatar-badge';
import { LiveStreamIcon } from '@/components/live-stream-icon';
import { LogoutButton } from '@/modules/auth/components/logout-button';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
import { currentAccount } from '@/server/auth/session';
import { VendorSearch } from '@/modules/vendors/components/vendor-search';
import { VendorResults, VendorLoading } from '@/modules/vendors/components/vendor-results';
import type { VendorQuery } from '@/modules/vendors/vendor.schema';

export const metadata: Metadata = { title: 'Vendors — Make My Marriage', referrer: 'no-referrer' };
const navItems = [
  { icon: 'dashboard', label: 'Overview', href: '/onboarding', active: false },
  { icon: 'event', label: 'Events', href: '/events', active: false },
  { icon: 'check_circle', label: 'Tasks', href: '/tasks', active: false },
  { icon: 'payments', label: 'Expenses', href: '/expenses', active: false },
  { icon: 'storefront', label: 'Vendors', href: '/vendors', active: true },
  { icon: 'group', label: 'Guest Management', href: '/guests', active: false },
  { icon: 'mail', label: 'Invitations', href: '/invitations', active: false },
  { icon: 'language', label: 'Wedding Website', href: '/website', active: false },
  { icon: 'photo_library', label: 'Photo Gallery', href: '/gallery', active: false },
  { icon: 'live_tv', label: 'Live Streaming', href: '/live-streaming', active: false },
  { icon: 'diversity_3', label: 'Team Members', href: '/team', active: false },
] as const;

export default async function VendorsPage({
  searchParams,
}: {
  searchParams: Promise<VendorQuery>;
}) {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const meta = await readWorkspaceMeta(account);
  if (!meta) redirect('/onboarding');
  const { initials, weddingName, weddingDateLabel, weddingAvatarUrl } = meta;
  const { fullName, avatarUrl } = account.user;
  const showDayMode = account.membership?.role === 'ADMIN';
  const query = await searchParams;
  const service = typeof query.service === 'string' ? query.service : '';
  const area = typeof query.area === 'string' ? query.area : '';
  const searchKey = JSON.stringify([service, area]);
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
              <span className="symbol" aria-hidden>
                arrow_back
              </span>
              <span className="sr-only">Overview</span>
            </Link>
            <h1 className="font-display text-[28px] tracking-tight lg:font-sans lg:text-xl lg:font-bold">
              Vendors
            </h1>
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <AvatarBadge
              src={avatarUrl}
              alt="My account"
              fallback={fullName.slice(0, 1).toUpperCase()}
              size="sm"
              href="/account"
              title="My account"
            />
            <LogoutButton compact />
          </div>
        </header>

        <main className="mx-auto flex max-w-[1240px] flex-col gap-6 p-4 sm:gap-8 sm:px-6 sm:py-8">
          <SessionSync />
          <div className="hidden sm:block">
            <h2 className="font-display text-[40px] leading-tight">Vendor Discovery</h2>
            <p className="mt-2 text-body-md text-on-surface-variant">
              Find wedding vendors across India and worldwide by service and city or locality.
            </p>
          </div>
          {account.membership && !account.localOnly && (
            <VendorSearch key={searchKey} service={service} area={area} />
          )}
          <Suspense key={searchKey} fallback={<VendorLoading area={area} />}>
            <VendorResults query={query} account={account} />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
