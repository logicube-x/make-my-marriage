import 'server-only';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { User } from '@/modules/auth/auth.model';
import { Wedding } from '@/modules/onboarding/onboarding.model';
import { getPhotoStorage, photoStorageMode } from '@/server/integrations/r2/storage';
import { connectMongoDB } from '@/server/mongodb';

const MAX_AVATAR_BYTES = 4 * 1024 * 1024;
const AVATAR_SIZE = 256;
const READ_URL_TTL_SECONDS = 3600;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export type AvatarScope = 'user' | 'wedding';

export type AvatarResult = { ok: true; url: string | null } | { ok: false; message: string };

/**
 * Generate a short-lived signed read URL for a private Backblaze B2 avatar object.
 * Presigning is local HMAC signing — zero network round-trips.
 */
export async function signAvatarUrl(key?: string | null): Promise<string | null> {
  if (!key || (!key.startsWith('avatars/user/') && !key.startsWith('avatars/wedding/'))) {
    return null;
  }
  const storage = getPhotoStorage();
  if (!storage || storage.mode !== 's3') return null;
  try {
    const signed = await storage.createPresignedGet(
      key,
      'THUMBNAIL',
      'avatar.webp',
      READ_URL_TTL_SECONDS,
    );
    return signed.url;
  } catch {
    return null;
  }
}

async function processAvatar(bytes: Buffer): Promise<Buffer> {
  const metadata = await sharp(bytes, { limitInputPixels: 40_000_000 }).metadata();
  if (!metadata.format || !['jpeg', 'png', 'webp'].includes(metadata.format)) {
    throw new Error('Unsupported image format.');
  }
  // Auto-orient, center-crop square, resize to 256x256 WebP, stripping all EXIF/GPS metadata.
  return sharp(bytes, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: 'cover', position: 'centre' })
    .webp({ quality: 84 })
    .toBuffer();
}

export async function saveAvatarFile(
  scope: AvatarScope,
  ownerId: string,
  file: File,
): Promise<AvatarResult> {
  if (photoStorageMode() !== 's3') {
    return { ok: false, message: 'Photo storage is not configured yet.' };
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return { ok: false, message: 'Choose a JPG, PNG, or WebP image.' };
  }
  if (file.size <= 0 || file.size > MAX_AVATAR_BYTES) {
    return { ok: false, message: 'Image must be smaller than 4 MB.' };
  }

  const storage = getPhotoStorage();
  if (!storage) {
    return { ok: false, message: 'Photo storage is unavailable.' };
  }

  let webp: Buffer;
  try {
    const raw = Buffer.from(await file.arrayBuffer());
    webp = await processAvatar(raw);
  } catch {
    return { ok: false, message: 'Please choose a valid JPG, PNG, or WebP photo.' };
  }

  const newKey = `avatars/${scope}/${ownerId}/${randomUUID()}.webp`;
  try {
    await storage.putObjectBytes(newKey, webp, 'image/webp');
  } catch {
    return { ok: false, message: 'Could not upload photo. Please try again.' };
  }

  await connectMongoDB();
  let previousKey: string | undefined;
  try {
    if (scope === 'user') {
      const prev = await User.findByIdAndUpdate(
        ownerId,
        { $set: { avatarKey: newKey } },
        { returnDocument: 'before' },
      )
        .select('avatarKey')
        .lean();
      previousKey = prev?.avatarKey ?? undefined;
    } else {
      const prev = await Wedding.findOneAndUpdate(
        { _id: ownerId, state: { $in: ['DRAFT', 'ACTIVE'] } },
        { $set: { avatarKey: newKey } },
        { returnDocument: 'before' },
      )
        .select('avatarKey')
        .lean();
      if (!prev) {
        await storage.deleteObject(newKey).catch(() => false);
        return { ok: false, message: 'Wedding workspace not found.' };
      }
      previousKey = prev.avatarKey ?? undefined;
    }
  } catch {
    await storage.deleteObject(newKey).catch(() => false);
    return { ok: false, message: 'Could not save photo. Please try again.' };
  }

  if (previousKey && previousKey !== newKey) {
    await storage.deleteObject(previousKey).catch(() => false);
  }

  const url = await signAvatarUrl(newKey);
  return { ok: true, url };
}

export async function removeAvatarFile(scope: AvatarScope, ownerId: string): Promise<AvatarResult> {
  await connectMongoDB();
  let previousKey: string | undefined;
  if (scope === 'user') {
    const prev = await User.findByIdAndUpdate(
      ownerId,
      { $unset: { avatarKey: 1 } },
      { returnDocument: 'before' },
    )
      .select('avatarKey')
      .lean();
    previousKey = prev?.avatarKey ?? undefined;
  } else {
    const prev = await Wedding.findOneAndUpdate(
      { _id: ownerId, state: { $in: ['DRAFT', 'ACTIVE'] } },
      { $unset: { avatarKey: 1 } },
      { returnDocument: 'before' },
    )
      .select('avatarKey')
      .lean();
    previousKey = prev?.avatarKey ?? undefined;
  }

  if (previousKey) {
    const storage = getPhotoStorage();
    if (storage) {
      await storage.deleteObject(previousKey).catch(() => false);
    }
  }
  return { ok: true, url: null };
}
