import 'server-only';
import mongoose, { Schema, model, type Model, type InferSchemaType } from 'mongoose';
import { mailPurposes } from '@/modules/mail/preview.types';

const recipientSchema = new Schema(
  {
    householdId: { type: Schema.Types.ObjectId, required: true },
    inviteVersion: { type: Number, required: true },
    status: {
      type: String,
      enum: ['Pending', 'Sending', 'Sent', 'Failed', 'Needs review', 'Skipped'] as const,
      required: true,
    },
    providerId: String,
    sentAt: Date,
    errorReason: { type: String, maxlength: 160 },
    sendKey: String,
  },
  { _id: false },
);

const batchSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true },
    provider: {
      type: String,
      enum: ['resend', 'gmail'] as const,
      default: 'resend',
      required: true,
    },
    campaignId: { type: Schema.Types.ObjectId, required: true },
    sequence: { type: Number, required: true, default: 1, min: 1 },
    batchCount: { type: Number, default: 1, min: 1 },
    purpose: { type: String, enum: mailPurposes, default: 'INVITATION', required: true },
    eventIds: { type: [String], default: undefined },
    selectionDigest: String,
    retryOfCampaignId: Schema.Types.ObjectId,
    recipients: {
      type: [recipientSchema],
      required: true,
      validate: (rows: unknown[]) => rows.length >= 1 && rows.length <= 50,
    },
    state: {
      type: String,
      enum: ['PENDING', 'PROCESSING', 'COMPLETE', 'REVIEW'],
      default: 'PENDING',
      required: true,
    },
    attempts: { type: Number, default: 0 },
    leaseId: String,
    leaseUntil: Date,
    sendKey: String,
    firstSentAt: Date,
    purgeAt: Date,
  },
  { timestamps: true, collection: 'mailBatches' },
);

export type Batch = InferSchemaType<typeof batchSchema>;
export const MailBatch =
  (mongoose.models.MailBatch as Model<Batch> | undefined) ?? model<Batch>('MailBatch', batchSchema);
