import {
  MAX_PHOTO_BYTES,
  photoMediaTypes,
  photoStatuses,
  photoViewModes,
  reviewDecisions,
  type PhotoMediaType,
  type PhotoStatus,
  type PhotoViewMode,
  type ReviewDecision,
} from '@/modules/gallery/photo.types';

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validPhotoObjectId(value: unknown): value is string {
  return typeof value === 'string' && OBJECT_ID_RE.test(value);
}

export function validUploadId(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function isPhotoMediaType(value: unknown): value is PhotoMediaType {
  return typeof value === 'string' && (photoMediaTypes as readonly string[]).includes(value);
}

export function isPhotoStatus(value: unknown): value is PhotoStatus {
  return typeof value === 'string' && (photoStatuses as readonly string[]).includes(value);
}

export function isPhotoViewMode(value: unknown): value is PhotoViewMode {
  return typeof value === 'string' && (photoViewModes as readonly string[]).includes(value);
}

export function isReviewDecision(value: unknown): value is ReviewDecision {
  return typeof value === 'string' && (reviewDecisions as readonly string[]).includes(value);
}

type SchemaResult<T> = { ok: true; data: T } | { ok: false; message: string; fields?: string[] };

function hasUnknownKeys(body: Record<string, unknown>, allowed: readonly string[]) {
  return Object.keys(body).some((key) => !allowed.includes(key));
}

export function prepareUploadSchema(body: Record<string, unknown>): SchemaResult<{
  uploadId: string;
  eventId: string;
  contentType: PhotoMediaType;
  bytes?: number;
}> {
  if (hasUnknownKeys(body, ['uploadId', 'eventId', 'contentType', 'bytes'])) {
    return { ok: false, message: 'Unexpected fields in upload request.' };
  }
  const fields: string[] = [];
  if (!validUploadId(body.uploadId)) fields.push('uploadId');
  if (!validPhotoObjectId(body.eventId)) fields.push('eventId');
  if (!isPhotoMediaType(body.contentType)) fields.push('contentType');
  if (body.bytes !== undefined) {
    if (
      typeof body.bytes !== 'number' ||
      !Number.isSafeInteger(body.bytes) ||
      body.bytes < 1 ||
      body.bytes > MAX_PHOTO_BYTES
    ) {
      fields.push('bytes');
    }
  }
  if (fields.length) {
    return {
      ok: false,
      message:
        'Check the selected album, upload ID, file type (JPEG, PNG or WebP) and 10 MB limit.',
      fields,
    };
  }
  return {
    ok: true,
    data: {
      uploadId: (body.uploadId as string).toLowerCase(),
      eventId: body.eventId as string,
      contentType: body.contentType as PhotoMediaType,
      ...(typeof body.bytes === 'number' && { bytes: body.bytes }),
    },
  };
}

export function reviewPhotoSchema(
  body: Record<string, unknown>,
): SchemaResult<{ decision: ReviewDecision }> {
  if (hasUnknownKeys(body, ['decision']) || !isReviewDecision(body.decision)) {
    return {
      ok: false,
      message: 'Choose APPROVE or REJECT for this pending photo.',
      fields: ['decision'],
    };
  }
  return { ok: true, data: { decision: body.decision } };
}

export function galleryLinkCreateSchema(body: Record<string, unknown>): SchemaResult<{
  expiresAt: Date;
  eventId?: string;
  allowUpload: boolean;
}> {
  if (hasUnknownKeys(body, ['expiresAt', 'eventId', 'allowUpload'])) {
    return { ok: false, message: 'Unexpected fields in gallery link request.' };
  }
  const fields: string[] = [];
  let parsedDate: Date | null = null;
  if (typeof body.expiresAt === 'string') {
    const candidate = new Date(body.expiresAt);
    if (!Number.isNaN(candidate.getTime()) && candidate.getTime() > Date.now()) {
      parsedDate = candidate;
    }
  }
  if (!parsedDate) fields.push('expiresAt');
  if (body.eventId !== undefined && !validPhotoObjectId(body.eventId)) fields.push('eventId');
  if (body.allowUpload !== undefined && typeof body.allowUpload !== 'boolean') {
    fields.push('allowUpload');
  }
  if (fields.length || !parsedDate) {
    return {
      ok: false,
      message: 'Provide a future expiry date and valid optional album or upload permission.',
      fields,
    };
  }
  return {
    ok: true,
    data: {
      expiresAt: parsedDate,
      ...(typeof body.eventId === 'string' && { eventId: body.eventId }),
      allowUpload: body.allowUpload === true,
    },
  };
}

export function encodePhotoCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ t: createdAt.toISOString(), id })).toString('base64url');
}

export function decodePhotoCursor(cursor: string | null): { createdAt: Date; id: string } | null {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as {
      t?: unknown;
      id?: unknown;
    };
    if (typeof parsed.t !== 'string' || !validPhotoObjectId(parsed.id)) return null;
    const createdAt = new Date(parsed.t);
    if (Number.isNaN(createdAt.getTime())) return null;
    return { createdAt, id: parsed.id };
  } catch {
    return null;
  }
}
