import 'server-only';
import type { ClientSession } from 'mongoose';
import { WeddingEvent } from '@/modules/events/event.model';
import { insertEventNames } from '@/modules/events/event.repository';
import { Task } from '@/modules/onboarding/planning.model';

export async function readWork(weddingId: string, session?: ClientSession) {
  const events = await WeddingEvent.find({ weddingId, removedAt: null })
    .select('name')
    .sort({ _id: 1 })
    .session(session ?? null)
    .lean();
  const tasks = await Task.find({ weddingId })
    .select('title templateKey dueOn dueMode offsetDays status')
    .sort({ _id: 1 })
    .session(session ?? null)
    .lean();
  return { functions: events.map((event) => event.name), tasks };
}

export async function addWork(
  weddingId: string,
  functions: string[],
  tasks: { title: string; templateKey: string; offsetDays: number; dueOn?: string }[],
  session: ClientSession,
) {
  await insertEventNames(weddingId, functions, session);
  if (tasks.length)
    await Task.insertMany(
      tasks.map((task) => ({ ...task, weddingId, dueMode: 'AUTO' })),
      { session },
    );
}

export async function moveDeadlines(
  weddingId: string,
  changes: { id: string; dueOn?: string }[],
  session: ClientSession,
) {
  if (!changes.length) return;
  await Task.bulkWrite(
    changes.map(({ id, dueOn }) => ({
      updateOne: {
        filter: { _id: id, weddingId, status: 'PENDING', dueMode: 'AUTO' },
        update: dueOn ? { $set: { dueOn } } : { $unset: { dueOn: 1 } },
      },
    })),
    { session },
  );
}
