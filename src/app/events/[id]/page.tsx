import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { EventDetailView } from '@/modules/events/components/event-detail-view';
import { getEvent } from '@/modules/events/event.service';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Event details — Make My Marriage' };

export default async function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const { id } = await params;
  const result = await getEvent(account, id);

  if (!result.ok) {
    return (
      <main className="mx-auto max-w-lg p-8 text-center">
        <SessionSync />
        <h1 className="font-display text-headline-md text-primary">Event unavailable</h1>
        <p role="alert" className="mt-2 text-body-md text-on-surface-variant">
          {result.message}
        </p>
        <Link
          href="/events"
          className="mt-6 inline-flex min-h-10 items-center rounded-xl bg-primary-container px-4 py-2 text-label-lg text-white hover:bg-primary"
        >
          Back to Events
        </Link>
      </main>
    );
  }

  return (
    <>
      <SessionSync />
      <EventDetailView
        fullName={account.user.fullName}
        userAvatarUrl={account.user.avatarUrl}
        initialDetail={result.data}
      />
    </>
  );
}
