import 'server-only';
import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

export const grantKinds = ['TEAM_INVITE', 'FAMILY', 'GALLERY', 'STREAM'] as const;
export type GrantKind = (typeof grantKinds)[number];

const accessGrantSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true },
    tokenDigest: { type: String, required: true },
    kind: { type: String, enum: grantKinds, required: true },
    householdId: Schema.Types.ObjectId,
    inviteVersion: { type: Number, validate: Number.isSafeInteger },
    eventId: Schema.Types.ObjectId,
    allowUpload: { type: Boolean, default: false, required: true },
    recipientEmail: { type: String, trim: true, lowercase: true, maxlength: 254 },
    invitedRole: { type: String, enum: ['ADMIN', 'ORGANISER'] },
    expiresAt: { type: Date, required: true },
    revokedAt: Date,
    usedAt: Date,
  },
  { timestamps: true, collection: 'accessGrants' },
);

export type AccessGrantRecord = InferSchemaType<typeof accessGrantSchema>;
export const AccessGrant: Model<AccessGrantRecord> =
  (mongoose.models.AccessGrant as Model<AccessGrantRecord> | undefined) ??
  model<AccessGrantRecord>('AccessGrant', accessGrantSchema);
