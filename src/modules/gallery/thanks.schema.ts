import { validPhotoObjectId } from '@/modules/gallery/photo.schema';

const MAX_THANKS_HOUSEHOLDS = 1000;

type ParseOk<T> = { success: true; data: T };
type ParseErr = { success: false; error: string };
type ParseResult<T> = ParseOk<T> | ParseErr;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function hasOnlyKeys(obj: Record<string, unknown>, allowed: Set<string>): boolean {
  return Object.keys(obj).every((key) => allowed.has(key));
}

function validIsoDateTime(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(trimmed)) return false;
  return !Number.isNaN(Date.parse(trimmed));
}

function parseIdArray(value: unknown): ParseResult<string[]> {
  if (!Array.isArray(value) || value.length === 0) {
    return { success: false, error: 'Select at least one family.' };
  }
  if (value.length > MAX_THANKS_HOUSEHOLDS) {
    return { success: false, error: `Select up to ${MAX_THANKS_HOUSEHOLDS} families at once.` };
  }
  const ids: string[] = [];
  for (const item of value) {
    if (!validPhotoObjectId(item)) {
      return { success: false, error: 'Invalid household ID.' };
    }
    ids.push(item);
  }
  return { success: true, data: ids };
}

export function parseThankYouMessage(value: unknown): ParseResult<{ message: string }> {
  if (!isPlainRecord(value) || !hasOnlyKeys(value, new Set(['message']))) {
    return { success: false, error: 'Invalid thank-you message request.' };
  }
  if (typeof value.message !== 'string') {
    return { success: false, error: 'Write a thank-you note.' };
  }
  const trimmed = value.message.trim();
  if (trimmed.length < 10) {
    return { success: false, error: 'Write a short thank-you note of at least 10 characters.' };
  }
  if (trimmed.length > 1200) {
    return { success: false, error: 'Keep the thank-you note under 1,200 characters.' };
  }
  return { success: true, data: { message: trimmed } };
}

export function parseThanksPreview(value: unknown): ParseResult<{
  householdIds: string[];
  subject?: string;
  message?: string;
  expiresAt?: string;
  allowUpload?: boolean;
}> {
  if (
    !isPlainRecord(value) ||
    !hasOnlyKeys(value, new Set(['householdIds', 'subject', 'message', 'expiresAt', 'allowUpload']))
  ) {
    return { success: false, error: 'Invalid preview request.' };
  }
  const ids = parseIdArray(value.householdIds);
  if (!ids.success) return ids;

  let subject: string | undefined;
  if ('subject' in value && value.subject !== undefined) {
    if (typeof value.subject !== 'string') return { success: false, error: 'Invalid subject.' };
    const trimmed = value.subject.trim();
    if (trimmed.length < 4 || trimmed.length > 140) {
      return { success: false, error: 'Subject must be between 4 and 140 characters.' };
    }
    subject = trimmed;
  }

  let message: string | undefined;
  if ('message' in value && value.message !== undefined) {
    if (typeof value.message !== 'string') return { success: false, error: 'Invalid message.' };
    const trimmed = value.message.trim();
    if (trimmed.length < 10 || trimmed.length > 1200) {
      return { success: false, error: 'Message must be between 10 and 1,200 characters.' };
    }
    message = trimmed;
  }

  let expiresAt: string | undefined;
  if ('expiresAt' in value && value.expiresAt !== undefined) {
    if (!validIsoDateTime(value.expiresAt)) {
      return { success: false, error: 'Choose a valid gallery link expiry date.' };
    }
    expiresAt = value.expiresAt;
  }

  let allowUpload: boolean | undefined;
  if ('allowUpload' in value && value.allowUpload !== undefined) {
    if (typeof value.allowUpload !== 'boolean') {
      return { success: false, error: 'Invalid guest upload setting.' };
    }
    allowUpload = value.allowUpload;
  }

  return {
    success: true,
    data: {
      householdIds: ids.data,
      ...(subject !== undefined && { subject }),
      ...(message !== undefined && { message }),
      ...(expiresAt !== undefined && { expiresAt }),
      ...(allowUpload !== undefined && { allowUpload }),
    },
  };
}

export function parseThanksSend(value: unknown): ParseResult<{
  campaignId: string;
  selectionDigest: string;
  householdIds: string[];
  subject: string;
  message: string;
  expiresAt: string;
  allowUpload: boolean;
}> {
  if (
    !isPlainRecord(value) ||
    !hasOnlyKeys(
      value,
      new Set([
        'campaignId',
        'selectionDigest',
        'householdIds',
        'subject',
        'message',
        'expiresAt',
        'allowUpload',
      ]),
    )
  ) {
    return { success: false, error: 'Invalid campaign request.' };
  }
  if (!validPhotoObjectId(value.campaignId)) {
    return { success: false, error: 'Invalid campaign ID.' };
  }
  if (
    typeof value.selectionDigest !== 'string' ||
    value.selectionDigest.length < 16 ||
    value.selectionDigest.length > 128
  ) {
    return { success: false, error: 'Invalid preview digest.' };
  }
  const ids = parseIdArray(value.householdIds);
  if (!ids.success) return ids;
  if (typeof value.subject !== 'string') return { success: false, error: 'Invalid subject.' };
  const subject = value.subject.trim();
  if (subject.length < 4 || subject.length > 140) {
    return { success: false, error: 'Subject must be between 4 and 140 characters.' };
  }
  if (typeof value.message !== 'string') return { success: false, error: 'Invalid message.' };
  const message = value.message.trim();
  if (message.length < 10 || message.length > 1200) {
    return { success: false, error: 'Message must be between 10 and 1,200 characters.' };
  }
  if (!validIsoDateTime(value.expiresAt)) {
    return { success: false, error: 'Choose a valid gallery link expiry date.' };
  }
  if (
    'allowUpload' in value &&
    value.allowUpload !== undefined &&
    typeof value.allowUpload !== 'boolean'
  ) {
    return { success: false, error: 'Invalid guest upload setting.' };
  }
  return {
    success: true,
    data: {
      campaignId: value.campaignId,
      selectionDigest: value.selectionDigest,
      householdIds: ids.data,
      subject,
      message,
      expiresAt: value.expiresAt,
      allowUpload: value.allowUpload === true,
    },
  };
}

export function validThanksCampaignId(value: unknown): value is string {
  return validPhotoObjectId(value);
}
