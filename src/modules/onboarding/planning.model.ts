import 'server-only';
import mongoose, { Schema, model, type Model, type InferSchemaType } from 'mongoose';

const eventSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    status: {
      type: String,
      enum: ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'],
      default: 'SCHEDULED',
      required: true,
    },
    rev: { type: Number, default: 0, min: 0, required: true },
    removedAt: Date,
  },
  { timestamps: true, collection: 'events' },
);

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

type EventRecord = InferSchemaType<typeof eventSchema>;
type TaskRecord = InferSchemaType<typeof taskSchema>;
export const WeddingEvent: Model<EventRecord> =
  (mongoose.models.WeddingEvent as Model<EventRecord> | undefined) ??
  model<EventRecord>('WeddingEvent', eventSchema);
export const Task: Model<TaskRecord> =
  (mongoose.models.Task as Model<TaskRecord> | undefined) ?? model<TaskRecord>('Task', taskSchema);
