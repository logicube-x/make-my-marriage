import 'server-only';
import mongoose, { Schema, model, type Model, type InferSchemaType } from 'mongoose';
import { creators, traditions, zones } from '@/modules/onboarding/onboarding.types';

const selectionSchema = new Schema(
  {
    functions: { type: [String], required: true },
    checklist: { type: Boolean, required: true },
  },
  { _id: false },
);

const planFields = {
  selection: { type: selectionSchema },
  creator: { type: String, required: true, enum: creators },
  couple: {
    brideName: { type: String, maxlength: 100 },
    groomName: { type: String, maxlength: 100 },
  },
  weddingDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
  undecided: { type: Boolean, default: false },
  timeZone: { type: String, required: true, enum: zones.map(([zone]) => zone) },
  tradition: { type: String, enum: traditions.map((t) => t.toUpperCase()) },
  rev: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
} as const;

export const localDraftSchema = new Schema(
  {
    ...planFields,
    localWork: {
      type: new Schema(
        {
          functions: { type: [String], required: true },
          taskKeys: { type: [String], required: true },
        },
        { _id: false },
      ),
    },
  },
  { _id: false, minimize: false },
);
export type Plan = InferSchemaType<typeof localDraftSchema>;

const weddingSchema = new Schema(
  {
    ...planFields,
    state: {
      type: String,
      required: true,
      enum: ['DRAFT', 'ACTIVE', 'DELETING'],
      default: 'DRAFT',
    },
    teamRev: { type: Number, required: true, default: 0, min: 0, validate: Number.isSafeInteger },
    contactsEndAt: Date,
    galleryEndAt: Date,
  },
  { timestamps: true, minimize: false, collection: 'weddings' },
);

type WeddingRecord = InferSchemaType<typeof weddingSchema>;
export const Wedding: Model<WeddingRecord> =
  (mongoose.models.Wedding as Model<WeddingRecord> | undefined) ??
  model<WeddingRecord>('Wedding', weddingSchema);
