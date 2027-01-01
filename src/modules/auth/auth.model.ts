import 'server-only';
import { localDraftSchema } from '@/modules/onboarding/onboarding.model';
import mongoose, { Schema, model, type Model, type InferSchemaType } from 'mongoose';

const verificationSchema = new Schema(
  {
    digest: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    fullName: { type: String, trim: true, required: true, maxLength: 100 },
    emailKey: { type: String, trim: true, lowercase: true, required: true, maxLength: 254 },
    passwordHash: { type: String, select: false },
    googleSub: { type: String, select: false, maxLength: 255 },
    sessionVersion: { type: Number, required: true, default: 0 },
    localDraft: { type: localDraftSchema, select: false },
    avatarKey: { type: String, maxLength: 300 },
    verifiedAt: Date,
    verification: { type: verificationSchema, select: false },
    passwordReset: { type: verificationSchema, select: false },
  },
  { timestamps: true, collection: 'users' },
);

type UserRecord = InferSchemaType<typeof userSchema>;
export const User: Model<UserRecord> =
  (mongoose.models.User as Model<UserRecord> | undefined) ?? model<UserRecord>('User', userSchema);
