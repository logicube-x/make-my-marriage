import 'server-only';
import { Types, type ClientSession } from 'mongoose';
import { Task } from '@/modules/tasks/task.model';
import type { TaskDueMode, TaskFilter, TaskStatus } from '@/modules/tasks/task.types';
import { connectMongoDB } from '@/server/mongodb';

export type StoredTask = {
  id: string;
  title: string;
  status: TaskStatus;
  dueMode: TaskDueMode;
  dueOn?: string;
  eventId?: string;
  assigneeId?: string;
  completedAt?: Date;
};

function mapTask(doc: {
  _id: { toString(): string };
  title: string;
  status: TaskStatus;
  dueMode: TaskDueMode;
  dueOn?: string | null;
  eventId?: { toString(): string } | null;
  assigneeId?: { toString(): string } | null;
  completedAt?: Date | null;
}): StoredTask {
  return {
    id: doc._id.toString(),
    title: doc.title,
    status: doc.status,
    dueMode: doc.dueMode,
    ...(doc.dueOn && { dueOn: doc.dueOn }),
    ...(doc.eventId && { eventId: doc.eventId.toString() }),
    ...(doc.assigneeId && { assigneeId: doc.assigneeId.toString() }),
    ...(doc.completedAt && { completedAt: doc.completedAt }),
  };
}

export async function findTasks(weddingId: string, filter?: TaskFilter): Promise<StoredTask[]> {
  await connectMongoDB();
  const query: Record<string, unknown> = { weddingId };
  if (filter?.status) query.status = filter.status;
  if (filter?.eventId) query.eventId = filter.eventId;
  if (filter?.assigneeId) query.assigneeId = filter.assigneeId;

  const docs = await Task.find(query)
    .select('title status dueMode dueOn eventId assigneeId completedAt')
    .sort({ _id: 1 })
    .lean();
  return docs.map(mapTask);
}

export async function findTaskById(weddingId: string, taskId: string): Promise<StoredTask | null> {
  await connectMongoDB();
  const doc = await Task.findOne({ _id: taskId, weddingId })
    .select('title status dueMode dueOn eventId assigneeId completedAt')
    .lean();
  return doc ? mapTask(doc) : null;
}

export async function findTasksForEvent(weddingId: string, eventId: string): Promise<StoredTask[]> {
  await connectMongoDB();
  const docs = await Task.find({ weddingId, eventId })
    .select('title status dueMode dueOn eventId assigneeId completedAt')
    .sort({ _id: 1 })
    .lean();
  return docs.map(mapTask);
}

export async function countPendingTasksByEvent(weddingId: string): Promise<Map<string, number>> {
  await connectMongoDB();
  const rows = await Task.aggregate<{ _id: Types.ObjectId; count: number }>([
    {
      $match: {
        weddingId: new Types.ObjectId(weddingId),
        status: 'PENDING',
        eventId: { $type: 'objectId' },
      },
    },
    { $group: { _id: '$eventId', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [row._id.toString(), row.count]));
}

export async function findOverdueTasks(
  weddingId: string,
  todayLocal: string,
): Promise<StoredTask[]> {
  await connectMongoDB();
  const docs = await Task.find({
    weddingId,
    status: 'PENDING',
    dueOn: { $type: 'string', $lt: todayLocal },
  })
    .select('title status dueMode dueOn eventId assigneeId completedAt')
    .sort({ dueOn: 1, _id: 1 })
    .lean();
  return docs.map(mapTask);
}

export async function insertTask(
  weddingId: string,
  fields: {
    title: string;
    eventId?: string;
    assigneeId?: string;
    dueOn?: string;
    dueMode: TaskDueMode;
  },
): Promise<StoredTask> {
  await connectMongoDB();
  const created = await Task.create({
    weddingId,
    ...fields,
    status: 'PENDING',
  });
  return mapTask(created);
}

export async function updateTaskAtomic(
  weddingId: string,
  taskId: string,
  updates: {
    set: Record<string, unknown>;
    unset: Record<string, 1>;
  },
): Promise<StoredTask | null> {
  await connectMongoDB();
  const updateDoc: Record<string, unknown> = {};
  if (Object.keys(updates.set).length) updateDoc.$set = updates.set;
  if (Object.keys(updates.unset).length) updateDoc.$unset = updates.unset;

  const updated = await Task.findOneAndUpdate({ _id: taskId, weddingId }, updateDoc, {
    returnDocument: 'after',
    runValidators: true,
  })
    .select('title status dueMode dueOn eventId assigneeId completedAt')
    .lean();
  return updated ? mapTask(updated) : null;
}

export async function deleteTaskAtomic(weddingId: string, taskId: string): Promise<boolean> {
  await connectMongoDB();
  const result = await Task.deleteOne({ _id: taskId, weddingId });
  return result.deletedCount === 1;
}

export async function unassignTasksForMember(
  weddingId: string,
  memberId: string,
  session: ClientSession,
) {
  await Task.updateMany(
    { weddingId, assigneeId: memberId },
    { $unset: { assigneeId: 1 } },
    { session },
  );
}

export async function unlinkTasksForEvent(
  weddingId: string,
  eventId: string,
  session: ClientSession,
) {
  await Task.updateMany({ weddingId, eventId }, { $unset: { eventId: 1 } }, { session });
}

export async function hasCompletedTask(weddingId: string): Promise<boolean> {
  await connectMongoDB();
  const count = await Task.countDocuments({ weddingId, status: 'COMPLETED' });
  return count > 0;
}
