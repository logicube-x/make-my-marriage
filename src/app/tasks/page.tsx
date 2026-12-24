import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { readSetup } from '@/modules/onboarding/onboarding.service';
import { TasksView } from '@/modules/tasks/components/tasks-view';
import { listTasks } from '@/modules/tasks/task.service';
import type { TaskStatus } from '@/modules/tasks/task.types';
import { currentAccount } from '@/server/auth/session';

export const metadata: Metadata = { title: 'Tasks — Make My Marriage' };

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const account = await currentAccount();
  if (!account) redirect('/login');
  const setup = await readSetup(account);
  if (!setup) redirect('/onboarding');

  const query = await searchParams;
  const rawStatus = typeof query.status === 'string' ? query.status : '';
  const initialStatus: '' | TaskStatus =
    rawStatus === 'PENDING' || rawStatus === 'COMPLETED' ? rawStatus : '';
  const initialEventId = typeof query.eventId === 'string' ? query.eventId : '';
  const initialAssigneeId = typeof query.assigneeId === 'string' ? query.assigneeId : '';

  const names = [setup.details.bride.trim(), setup.details.groom.trim()].filter(Boolean);
  const weddingName = names.join(' & ') || 'Your wedding';
  const initials = names.map((name) => name[0]).join('&') || '♡';
  const weddingDateLabel =
    setup.details.date && !setup.details.undecided
      ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' }).format(
          new Date(setup.details.date + 'T00:00:00Z'),
        )
      : 'Date not decided yet';

  const result = await listTasks(account);
  const initialData = result.ok
    ? result.data
    : {
        items: [],
        events: [],
        members: [],
        timeZone: setup.details.timeZone,
        today: '',
        counts: { total: 0, pending: 0, completed: 0, overdue: 0 },
      };

  return (
    <>
      <SessionSync />
      <TasksView
        fullName={account.user.fullName}
        weddingName={weddingName}
        weddingDateLabel={weddingDateLabel}
        initials={initials}
        initialData={initialData}
        initialFilter={{
          status: initialStatus,
          eventId: initialEventId,
          assigneeId: initialAssigneeId,
        }}
        localOnly={account.localOnly}
      />
    </>
  );
}
