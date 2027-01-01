import 'server-only';
import mongoose, { Schema, model, type Model, type InferSchemaType } from 'mongoose';
import { invitationDesignSchema } from '@/modules/invitation-design/design.model';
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

const siteSnapshotSchema = new Schema(
  {
    templateKey: { type: String, enum: ['classic', 'minimal', 'royal'], required: true },
    theme: { type: String, enum: ['forest', 'marigold', 'ivory'], required: true },
    couple: {
      brideName: { type: String, maxlength: 100 },
      groomName: { type: String, maxlength: 100 },
    },
    intro: { type: String, maxlength: 1000 },
    thankYou: { type: String, maxlength: 1000 },
    heroKey: { type: String, maxlength: 300 },
  },
  { _id: false },
);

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
    invitationDesign: invitationDesignSchema,
    site: {
      type: new Schema(
        {
          slug: {
            type: String,
            trim: true,
            lowercase: true,
            match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
            minlength: 3,
            maxlength: 80,
          },
          draft: { type: siteSnapshotSchema },
          published: { type: siteSnapshotSchema },
          publishedAt: Date,
        },
        { _id: false },
      ),
    },
    stream: {
      type: new Schema(
        {
          youtubeId: { type: String, match: /^[A-Za-z0-9_-]{11}$/ },
          enabled: { type: Boolean, default: false, required: true },
        },
        { _id: false },
      ),
    },
    contactsEndAt: Date,
    galleryEndAt: Date,
    avatarKey: { type: String, maxlength: 300 },
  },
  { timestamps: true, minimize: false, collection: 'weddings' },
);

type WeddingRecord = InferSchemaType<typeof weddingSchema>;
export const Wedding: Model<WeddingRecord> =
  (mongoose.models.Wedding as Model<WeddingRecord> | undefined) ??
  model<WeddingRecord>('Wedding', weddingSchema);
