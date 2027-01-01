import Link from 'next/link';
import { AdminDayModeLink } from '@/components/admin-day-mode-link';
import { AvatarBadge } from '@/components/avatar-badge';
import { LiveStreamIcon } from '@/components/live-stream-icon';

const navItems = [
  { icon: 'dashboard', label: 'Overview', href: '/onboarding', active: false },
  { icon: 'event', label: 'Events', href: '/events', active: false },
  { icon: 'check_circle', label: 'Tasks', href: '/tasks', active: false },
  { icon: 'payments', label: 'Expenses', href: '/expenses', active: false },
  { icon: 'storefront', label: 'Vendors', href: '/vendors', active: false },
  { icon: 'group', label: 'Guest Management', href: '/guests', active: true },
  { icon: 'mail', label: 'Invitations', href: '/invitations', active: false },
  { icon: 'language', label: 'Wedding Website', href: '/website', active: false },
  { icon: 'photo_library', label: 'Photo Gallery', href: '/gallery', active: false },
  { icon: 'live_tv', label: 'Live Streaming', href: '/live-streaming', active: false },
  { icon: 'diversity_3', label: 'Team Members', href: '/team', active: false },
] as const;

export function GuestSidebar({
  invitations,
  initials,
  weddingAvatarUrl,
  weddingName,
  weddingDateLabel,
  showDayMode,
}: {
  invitations: boolean;
  initials: string;
  weddingAvatarUrl?: string | null | undefined;
  weddingName: string;
  weddingDateLabel: string;
  showDayMode: boolean;
}) {
  return (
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
  );
}
