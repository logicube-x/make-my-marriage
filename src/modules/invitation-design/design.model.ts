import 'server-only';
import { Schema } from 'mongoose';
import {
  templates,
  fonts,
  colourPattern,
  copyLimits,
} from '@/modules/invitation-design/design.schema';

const colour = { type: String, required: true, match: colourPattern };
const snapshotSchema = new Schema(
  {
    template: { type: String, required: true, enum: templates },
    font: { type: String, required: true, enum: fonts },
    background: colour,
    text: colour,
    accent: colour,
    opening: { type: String, maxlength: copyLimits.opening },
    message: { type: String, required: true, maxlength: copyLimits.message },
    closing: { type: String, maxlength: copyLimits.closing },
    photoId: { type: String, match: /^[a-f0-9]{24}$/i, default: null },
  },
  { _id: false, strict: 'throw' },
);

export const invitationDesignSchema = new Schema(
  {
    rev: { type: Number, min: 1, required: true, validate: Number.isSafeInteger },
    draft: { type: snapshotSchema, required: true },
    published: snapshotSchema,
    publishedAt: Date,
  },
  { _id: false },
);
