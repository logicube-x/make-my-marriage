import 'server-only';
import type { ClientSession } from 'mongoose';
import { addWork, moveDeadlines, readWork } from '@/modules/onboarding/planning.repository';
import type { SavedWork, Setup } from '@/modules/onboarding/onboarding.types';
import { weddingTemplates } from '@/modules/onboarding/wedding-templates';

// Default lead time for this first checklist. Existing tasks retain their own offsets.
const defaultOffset = -7;
const catalog = new Map<string, string>(
  Object.values(weddingTemplates)
    .flatMap((template) => [...template.tasks])
    .map((task) => [task.templateKey, task.title] as const),
);

function deadline(date: string, offset: number) {
  if (!date) return {};
  const day = new Date(date + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() + offset);
  return { dueOn: day.toISOString().slice(0, 10) };
}

function additions(setup: Setup, existing: string[], keys: Set<string>) {
  const names = new Set(existing.map((name) => name.trim().toLowerCase()));
  const selectedNames = new Set([
    ...names,
    ...(setup.selection?.functions ?? []).map((name) => name.trim().toLowerCase()),
  ]);
  const functions =
    setup.selection?.functions.filter((name) => !names.has(name.toLowerCase())) ?? [];
  const tasks =
    setup.tradition && setup.selection?.checklist
      ? weddingTemplates[setup.tradition].tasks.filter((task) => {
          if (keys.has(task.templateKey)) return false;
          if (!('functions' in task) || !task.functions?.length) return true;
          return task.functions.some((fn) => selectedNames.has(fn.toLowerCase()));
        })
      : [];
  return { functions, tasks };
}

type LocalWork = { functions: string[]; taskKeys: string[] };
export function mergeDraft(setup: Setup, draft: LocalWork = { functions: [], taskKeys: [] }) {
  const added = additions(setup, draft.functions, new Set(draft.taskKeys));
  return {
    functions: [...draft.functions, ...added.functions],
    taskKeys: [...draft.taskKeys, ...added.tasks.map((task) => task.templateKey)],
  };
}

export function draftWork(draft: LocalWork, date: string): SavedWork {
  return {
    functions: draft.functions,
    tasks: draft.taskKeys.map((key) => ({
      title: catalog.get(key) ?? key,
      ...deadline(date, defaultOffset),
    })),
  };
}

export async function savedWork(weddingId: string, session?: ClientSession): Promise<SavedWork> {
  const { functions, tasks } = await readWork(weddingId, session);
  return {
    functions,
    tasks: tasks.map(({ title, dueOn }) => ({ title, ...(dueOn && { dueOn }) })),
  };
}

// The wedding revision was advanced in this transaction, serialising template applications.
export async function applyWork(
  weddingId: string,
  setup: Setup,
  dateChanged: boolean,
  session: ClientSession,
) {
  const { functions, tasks } = await readWork(weddingId, session);
  const added = additions(
    setup,
    functions,
    new Set(tasks.flatMap((task) => (task.templateKey ? [task.templateKey] : []))),
  );
  const date = setup.details.date;
  if (dateChanged) {
    const changes = tasks.flatMap((task) => {
      if (task.status !== 'PENDING' || task.dueMode !== 'AUTO' || task.offsetDays == null)
        return [];
      return [{ id: task._id.toString(), ...deadline(date, task.offsetDays) }];
    });
    await moveDeadlines(weddingId, changes, session);
  }
  await addWork(
    weddingId,
    added.functions,
    added.tasks.map((task) => ({
      ...task,
      offsetDays: defaultOffset,
      ...deadline(date, defaultOffset),
    })),
    session,
  );
}
