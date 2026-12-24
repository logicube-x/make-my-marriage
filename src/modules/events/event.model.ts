import 'server-only';
import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';
import { eventStatuses } from '@/modules/events/event.types';

const pointSchema = new Schema(
  {
    type: { type: String, enum: ['Point'], required: true },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator(coords: number[]) {
          const [lng, lat] = coords;
          return (
            coords.length === 2 &&
            typeof lng === 'number' &&
            typeof lat === 'number' &&
            Number.isFinite(lng) &&
            Number.isFinite(lat) &&
            lng >= -180 &&
            lng <= 180 &&
            lat >= -90 &&
            lat <= 90
          );
        },
        message: 'Coordinates must be [longitude, latitude] within valid ranges.',
      },
    },
  },
  { _id: false },
);

const venueSchema = new Schema(
  {
    name: { type: String, trim: true, maxlength: 120 },
    address: { type: String, trim: true, maxlength: 300 },
    landmark: { type: String, trim: true, maxlength: 160 },
    placeId: { type: String, trim: true, maxlength: 200 },
    point: { type: pointSchema },
  },
  { _id: false },
);

const eventSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500 },
    localDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
    localTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    startsAt: Date,
    venue: { type: venueSchema },
    status: {
      type: String,
      enum: eventStatuses,
      default: 'SCHEDULED',
      required: true,
    },
    rev: { type: Number, default: 0, min: 0, required: true, validate: Number.isSafeInteger },
    removedAt: Date,
  },
  { timestamps: true, collection: 'events' },
);

export type EventRecord = InferSchemaType<typeof eventSchema>;
export const WeddingEvent: Model<EventRecord> =
  (mongoose.models.WeddingEvent as Model<EventRecord> | undefined) ??
  model<EventRecord>('WeddingEvent', eventSchema);
