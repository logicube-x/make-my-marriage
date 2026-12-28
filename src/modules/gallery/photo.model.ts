import 'server-only';
import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

export const photoStatuses = ['STAGED', 'PENDING', 'APPROVED', 'REJECTED', 'DELETING'] as const;
export type PhotoStatus = (typeof photoStatuses)[number];

export const photoMediaTypes = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type PhotoMediaType = (typeof photoMediaTypes)[number];

const photoSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true },
    eventId: { type: Schema.Types.ObjectId, required: true },
    uploadId: { type: String, required: true, maxlength: 80 },
    memberId: Schema.Types.ObjectId,
    grantId: Schema.Types.ObjectId,
    status: { type: String, enum: photoStatuses, default: 'STAGED', required: true },
    declaredMediaType: { type: String, enum: photoMediaTypes, required: true },
    stagingKey: { type: String, maxlength: 300 },
    imageKey: { type: String, maxlength: 300 },
    thumbKey: { type: String, maxlength: 300 },
    bytes: { type: Number, min: 1 },
    mediaType: { type: String, enum: photoMediaTypes },
    width: { type: Number, min: 1 },
    height: { type: Number, min: 1 },
    submittedAt: Date,
    reviewedAt: Date,
    reviewerId: Schema.Types.ObjectId,
    purgeAt: Date,
  },
  { timestamps: true, collection: 'photos' },
);

photoSchema.pre('validate', function validateActor() {
  const hasMember = Boolean(this.memberId);
  const hasGrant = Boolean(this.grantId);
  if (hasMember === hasGrant) {
    throw new Error('A photo must record either memberId or grantId.');
  }
});

export type PhotoRecord = InferSchemaType<typeof photoSchema>;
export const Photo: Model<PhotoRecord> =
  (mongoose.models.Photo as Model<PhotoRecord> | undefined) ??
  model<PhotoRecord>('Photo', photoSchema);
