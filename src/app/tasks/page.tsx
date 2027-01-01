import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionSync } from '@/modules/auth/components/session-sync';
import { readWorkspaceMeta } from '@/modules/onboarding/onboarding.service';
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
  const [meta, query, result] = await Promise.all([
    readWorkspaceMeta(account),
    searchParams,
    listTasks(account),
  ]);
  if (!meta) redirect('/onboarding');

  const rawStatus = typeof query.status === 'string' ? query.status : '';
  const initialStatus: '' | TaskStatus =
    rawStatus === 'PENDING' || rawStatus === 'COMPLETED' ? rawStatus : '';
  const initialEventId = typeof query.eventId === 'string' ? query.eventId : '';
  const initialAssigneeId = typeof query.assigneeId === 'string' ? query.assigneeId : '';

  const initialData = result.ok
    ? result.data
    : {
        items: [],
        events: [],
        members: [],
        timeZone: meta.details.timeZone,
        today: '',
        counts: { total: 0, pending: 0, completed: 0, overdue: 0 },
      };

  return (
    <>
      <SessionSync />
      <TasksView
        fullName={account.user.fullName}
        weddingName={meta.weddingName}
        weddingDateLabel={meta.weddingDateLabel}
        initials={meta.initials}
        weddingAvatarUrl={meta.weddingAvatarUrl}
        userAvatarUrl={account.user.avatarUrl}
        initialData={initialData}
        initialFilter={{
          status: initialStatus,
          eventId: initialEventId,
          assigneeId: initialAssigneeId,
        }}
        localOnly={account.localOnly}
        showDayMode={account.membership?.role === 'ADMIN'}
      />
    </>
  );
}
