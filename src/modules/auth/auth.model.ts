import 'server-only';
import { Schema, model, models, type Model, type InferSchemaType } from 'mongoose';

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
    passwordHash: { type: String, required: true, select: false },
    sessionVersion: { type: Number, required: true, default: 0 },
    verifiedAt: Date,
    verification: { type: verificationSchema, select: false },
  },
  { timestamps: true, collection: 'users' },
);

type UserRecord = InferSchemaType<typeof userSchema>;
export const User: Model<UserRecord> =
  (models.User as Model<UserRecord> | undefined) ?? model<UserRecord>('User', userSchema);
