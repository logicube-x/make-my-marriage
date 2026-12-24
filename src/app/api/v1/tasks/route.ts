import { NextResponse } from 'next/server';
import { createTask, listTasks } from '@/modules/tasks/task.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export const GET = teamRoute('/api/v1/tasks', async ({ account, req }) => {
  const result = await listTasks(account, req.nextUrl.searchParams);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 200 });
});

export const POST = teamRoute('/api/v1/tasks', async ({ account, body }) => {
  const result = await createTask(account, body);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 201 });
});
