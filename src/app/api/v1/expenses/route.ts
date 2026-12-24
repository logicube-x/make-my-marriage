import { NextResponse } from 'next/server';
import { createExpense, listExpenses } from '@/modules/expenses/expense.service';
import { fromServiceFailure, teamRoute } from '@/server/auth/team-route';

export const GET = teamRoute('/api/v1/expenses', async ({ account, req }) => {
  const result = await listExpenses(account, req.nextUrl.searchParams);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: 200 });
});

export const POST = teamRoute('/api/v1/expenses', async ({ account, body }) => {
  const result = await createExpense(account, body);
  if (!result.ok) return fromServiceFailure(result);
  return NextResponse.json({ data: result.data }, { status: result.status });
});
