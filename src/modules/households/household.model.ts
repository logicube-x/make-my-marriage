import 'server-only';
import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';
import { cardStyles, rsvpAnswers } from '@/modules/households/household.types';

const replySchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, required: true },
    answer: { type: String, enum: rsvpAnswers, default: 'PENDING', required: true },
    rev: { type: Number, default: 0, min: 0, required: true, validate: Number.isSafeInteger },
    answeredAt: Date,
  },
  { _id: false },
);

const householdSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true },
    contactName: { type: String, required: true, trim: true, maxlength: 120 },
    nameKey: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    cardStyle: { type: String, enum: cardStyles, default: 'GENERAL', required: true },
    cardKey: { type: String, trim: true, maxlength: 100 },
    inviteVersion: {
      type: Number,
      default: 1,
      min: 1,
      required: true,
      validate: Number.isSafeInteger,
    },
    rev: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
      validate: Number.isSafeInteger,
    },
    replies: { type: [replySchema], default: [], required: true },
  },
  { timestamps: true, collection: 'households' },
);

export type HouseholdRecord = InferSchemaType<typeof householdSchema>;
export const Household: Model<HouseholdRecord> =
  (mongoose.models.Household as Model<HouseholdRecord> | undefined) ??
  model<HouseholdRecord>('Household', householdSchema);
