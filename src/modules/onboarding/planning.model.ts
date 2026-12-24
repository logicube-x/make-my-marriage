import 'server-only';
import mongoose, { Schema, model, type Model, type InferSchemaType } from 'mongoose';

const taskSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true },
    title: { type: String, required: true, trim: true },
    templateKey: String,
    status: { type: String, enum: ['PENDING', 'COMPLETED'], default: 'PENDING', required: true },
    dueMode: { type: String, enum: ['NONE', 'AUTO', 'MANUAL'], required: true },
    offsetDays: { type: Number, validate: Number.isSafeInteger },
    dueOn: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
  },
  { timestamps: true, collection: 'tasks' },
);

type TaskRecord = InferSchemaType<typeof taskSchema>;
export const Task: Model<TaskRecord> =
  (mongoose.models.Task as Model<TaskRecord> | undefined) ?? model<TaskRecord>('Task', taskSchema);
