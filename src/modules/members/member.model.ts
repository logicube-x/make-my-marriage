import 'server-only';
import mongoose, { Schema, model, type Model, type InferSchemaType } from 'mongoose';

const membershipSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    weddingId: { type: Schema.Types.ObjectId, required: true },
    role: { type: String, required: true, enum: ['ADMIN', 'ORGANISER'] },
  },
  { timestamps: true, collection: 'memberships' },
);

type MembershipRecord = InferSchemaType<typeof membershipSchema>;
export const Membership: Model<MembershipRecord> =
  (mongoose.models.Membership as Model<MembershipRecord> | undefined) ??
  model<MembershipRecord>('Membership', membershipSchema);
