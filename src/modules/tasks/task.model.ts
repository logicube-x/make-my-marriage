import 'server-only';
import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';
import { taskDueModes, taskStatuses } from '@/modules/tasks/task.types';

const taskSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    eventId: Schema.Types.ObjectId,
    assigneeId: Schema.Types.ObjectId,
    templateKey: String,
    status: { type: String, enum: taskStatuses, default: 'PENDING', required: true },
    dueMode: { type: String, enum: taskDueModes, required: true },
    offsetDays: { type: Number, validate: Number.isSafeInteger },
    dueOn: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
    completedAt: Date,
  },
  { timestamps: true, collection: 'tasks' },
);

export type TaskRecord = InferSchemaType<typeof taskSchema>;
export const Task: Model<TaskRecord> =
  (mongoose.models.Task as Model<TaskRecord> | undefined) ?? model<TaskRecord>('Task', taskSchema);
