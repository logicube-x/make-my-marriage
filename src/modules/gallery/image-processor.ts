import 'server-only';
import sharp from 'sharp';
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTO_DIMENSION,
  MAX_PHOTO_PIXELS,
  type PhotoMediaType,
} from '@/modules/gallery/photo.types';

export type ProcessedImage = {
  mediaType: PhotoMediaType;
  bytes: number;
  width: number;
  height: number;
  cleanBuffer: Buffer;
  thumbBuffer: Buffer;
  thumbMediaType: PhotoMediaType;
  strippedMetadata: boolean;
};

export type ImageValidationFailure = {
  ok: false;
  code:
    'EMPTY_FILE' | 'FILE_TOO_LARGE' | 'UNSUPPORTED_TYPE' | 'CORRUPT_IMAGE' | 'INVALID_DIMENSIONS';
  message: string;
};

export type ImageValidationResult = { ok: true; data: ProcessedImage } | ImageValidationFailure;

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_METADATA_CHUNKS = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']);

function detectMediaType(buffer: Buffer): PhotoMediaType | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIG)) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function validateDimensions(width: number, height: number): boolean {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height)) return false;
  if (width < 1 || height < 1) return false;
  if (width > MAX_PHOTO_DIMENSION || height > MAX_PHOTO_DIMENSION) return false;
  if (width * height > MAX_PHOTO_PIXELS) return false;
  return true;
}

/**
 * Strip JPEG APP1 (EXIF/GPS/XMP), APP2-APP15 (ICC/IPTC/Adobe), and COM markers,
 * while extracting pixel dimensions from the SOF marker.
 */
function sanitizeJpeg(buffer: Buffer):
  | ImageValidationFailure
  | {
      cleanBuffer: Buffer;
      width: number;
      height: number;
      strippedMetadata: boolean;
    } {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return { ok: false, code: 'CORRUPT_IMAGE', message: 'Invalid JPEG image header.' };
  }

  const out: Buffer[] = [buffer.subarray(0, 2)]; // SOI
  let offset = 2;
  let width = 0;
  let height = 0;
  let strippedMetadata = false;

  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) {
      return { ok: false, code: 'CORRUPT_IMAGE', message: 'Malformed JPEG marker structure.' };
    }
    while (offset < buffer.length && buffer[offset] === 0xff) offset += 1;
    if (offset >= buffer.length) break;

    const marker = buffer[offset]!;
    offset += 1;

    // EOI marker ends the image.
    if (marker === 0xd9) {
      out.push(Buffer.from([0xff, 0xd9]));
      break;
    }

    // Standalone markers without payload length (RST0-RST7, TEM).
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(Buffer.from([0xff, marker]));
      continue;
    }

    // SOS (Start of Scan): copy remainder verbatim up to end of file.
    if (marker === 0xda) {
      out.push(Buffer.from([0xff, 0xda]));
      out.push(buffer.subarray(offset));
      break;
    }

    if (offset + 2 > buffer.length) {
      return { ok: false, code: 'CORRUPT_IMAGE', message: 'Truncated JPEG segment.' };
    }
    const segLen = buffer.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buffer.length) {
      return { ok: false, code: 'CORRUPT_IMAGE', message: 'Invalid JPEG segment length.' };
    }

    const segmentEnd = offset + segLen;

    // Strip APP1-APP15 (0xE1-0xEF: EXIF/GPS/XMP/IPTC/ICC) and COM (0xFE).
    const isMetadataSegment = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (isMetadataSegment) {
      strippedMetadata = true;
      offset = segmentEnd;
      continue;
    }

    // Extract dimensions from SOF0-SOF3, SOF5-SOF7, SOF9-SOF11, SOF13-SOF15.
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      if (segLen < 7) {
        return { ok: false, code: 'CORRUPT_IMAGE', message: 'Truncated JPEG frame header.' };
      }
      height = buffer.readUInt16BE(offset + 3);
      width = buffer.readUInt16BE(offset + 5);
    }

    out.push(Buffer.from([0xff, marker]));
    out.push(buffer.subarray(offset, segmentEnd));
    offset = segmentEnd;
  }

  if (!validateDimensions(width, height)) {
    return {
      ok: false,
      code: 'INVALID_DIMENSIONS',
      message: 'Image dimensions could not be verified or exceed the safe limit.',
    };
  }

  return {
    cleanBuffer: Buffer.concat(out),
    width,
    height,
    strippedMetadata,
  };
}

/**
 * Strip PNG metadata chunks (eXIf, tEXt, iTXt, zTXt, tIME) and read IHDR dimensions.
 */
function sanitizePng(buffer: Buffer):
  | ImageValidationFailure
  | {
      cleanBuffer: Buffer;
      width: number;
      height: number;
      strippedMetadata: boolean;
    } {
  if (buffer.length < 33 || !buffer.subarray(0, 8).equals(PNG_SIG)) {
    return { ok: false, code: 'CORRUPT_IMAGE', message: 'Invalid PNG image header.' };
  }

  const out: Buffer[] = [buffer.subarray(0, 8)];
  let offset = 8;
  let width = 0;
  let height = 0;
  let sawIhdr = false;
  let sawIend = false;
  let strippedMetadata = false;

  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > buffer.length) {
      return { ok: false, code: 'CORRUPT_IMAGE', message: 'Truncated PNG chunk.' };
    }

    if (type === 'IHDR') {
      if (length !== 13 || sawIhdr) {
        return { ok: false, code: 'CORRUPT_IMAGE', message: 'Invalid PNG IHDR chunk.' };
      }
      width = buffer.readUInt32BE(offset + 8);
      height = buffer.readUInt32BE(offset + 12);
      sawIhdr = true;
    }

    if (PNG_METADATA_CHUNKS.has(type)) {
      strippedMetadata = true;
      offset = chunkEnd;
      continue;
    }

    out.push(buffer.subarray(offset, chunkEnd));
    offset = chunkEnd;

    if (type === 'IEND') {
      sawIend = true;
      break;
    }
  }

  if (!sawIhdr || !sawIend) {
    return { ok: false, code: 'CORRUPT_IMAGE', message: 'Incomplete PNG image data.' };
  }
  if (!validateDimensions(width, height)) {
    return {
      ok: false,
      code: 'INVALID_DIMENSIONS',
      message: 'Image dimensions could not be verified or exceed the safe limit.',
    };
  }

  return {
    cleanBuffer: Buffer.concat(out),
    width,
    height,
    strippedMetadata,
  };
}

/**
 * Strip WebP EXIF and XMP metadata chunks and extract VP8 / VP8L / VP8X dimensions.
 */
function sanitizeWebp(buffer: Buffer):
  | ImageValidationFailure
  | {
      cleanBuffer: Buffer;
      width: number;
      height: number;
      strippedMetadata: boolean;
    } {
  if (buffer.length < 20) {
    return { ok: false, code: 'CORRUPT_IMAGE', message: 'Invalid WebP image header.' };
  }

  const riffSize = buffer.readUInt32LE(4);
  const declaredEnd = Math.min(buffer.length, riffSize + 8);
  const chunks: Buffer[] = [];
  let offset = 12;
  let width = 0;
  let height = 0;
  let strippedMetadata = false;

  while (offset + 8 <= declaredEnd) {
    const fourCC = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const paddedSize = size + (size % 2);
    const chunkEnd = offset + 8 + paddedSize;
    if (offset + 8 + size > buffer.length) {
      return { ok: false, code: 'CORRUPT_IMAGE', message: 'Truncated WebP chunk.' };
    }

    if (fourCC === 'EXIF' || fourCC === 'XMP ') {
      strippedMetadata = true;
      offset = chunkEnd;
      continue;
    }

    if (fourCC === 'VP8X' && size >= 10) {
      width = 1 + buffer.readUIntLE(offset + 12, 3);
      height = 1 + buffer.readUIntLE(offset + 15, 3);
      // Clear EXIF (bit 3) and XMP (bit 2) flags in VP8X header copy.
      const copy = Buffer.from(buffer.subarray(offset, Math.min(chunkEnd, buffer.length)));
      copy[8] = (copy[8] ?? 0) & ~0x0c;
      chunks.push(copy);
      offset = chunkEnd;
      continue;
    }

    if (fourCC === 'VP8 ' && size >= 10 && !width) {
      width = buffer.readUInt16LE(offset + 14) & 0x3fff;
      height = buffer.readUInt16LE(offset + 16) & 0x3fff;
    } else if (fourCC === 'VP8L' && size >= 5 && !width) {
      const bits = buffer.readUInt32LE(offset + 9);
      width = 1 + (bits & 0x3fff);
      height = 1 + ((bits >> 14) & 0x3fff);
    }

    chunks.push(buffer.subarray(offset, Math.min(chunkEnd, buffer.length)));
    offset = chunkEnd;
  }

  if (!validateDimensions(width, height)) {
    return {
      ok: false,
      code: 'INVALID_DIMENSIONS',
      message: 'Image dimensions could not be verified or exceed the safe limit.',
    };
  }

  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 'ascii');

  return {
    cleanBuffer: Buffer.concat([header, body]),
    width,
    height,
    strippedMetadata,
  };
}

/**
 * Validate raw uploaded bytes, strip EXIF/GPS/XMP/comment metadata, verify pixel dimensions,
 * and prepare clean image + thumbnail buffers.
 *
 * Note: Zero-dependency thumbnail hook currently reuses the sanitized buffer. When `sharp`
 * (or Cloudflare Images) is approved and configured, swap resized thumbnail encoding here
 * without changing any repository or service logic.
 */
export function validateAndSanitizeImage(
  buffer: Buffer,
  declaredType?: PhotoMediaType,
): ImageValidationResult {
  if (!buffer.length) {
    return { ok: false, code: 'EMPTY_FILE', message: 'The uploaded file is empty.' };
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    return { ok: false, code: 'FILE_TOO_LARGE', message: 'Photos must be 10 MB or smaller.' };
  }

  const detected = detectMediaType(buffer);
  if (!detected) {
    return {
      ok: false,
      code: 'UNSUPPORTED_TYPE',
      message: 'Only valid JPEG, PNG and WebP images are supported.',
    };
  }
  if (declaredType && declaredType !== detected) {
    return {
      ok: false,
      code: 'UNSUPPORTED_TYPE',
      message: 'Uploaded file contents do not match the declared image type.',
    };
  }

  const sanitized =
    detected === 'image/jpeg'
      ? sanitizeJpeg(buffer)
      : detected === 'image/png'
        ? sanitizePng(buffer)
        : sanitizeWebp(buffer);
  if ('ok' in sanitized) return sanitized;

  return {
    ok: true,
    data: {
      mediaType: detected,
      bytes: sanitized.cleanBuffer.length,
      width: sanitized.width,
      height: sanitized.height,
      cleanBuffer: sanitized.cleanBuffer,
      thumbBuffer: sanitized.cleanBuffer,
      thumbMediaType: detected,
      strippedMetadata: sanitized.strippedMetadata,
    },
  };
}

/**
 * Generate a stripped, auto-oriented 480px WebP thumbnail using sharp.
 * Returns CORRUPT_IMAGE when the pixel stream cannot be decoded.
 */
export async function createThumbnailBuffer(
  cleanBuffer: Buffer,
): Promise<
  | { ok: true; data: { thumbBuffer: Buffer; thumbMediaType: PhotoMediaType } }
  | ImageValidationFailure
> {
  try {
    const thumbBuffer = await sharp(cleanBuffer)
      .rotate()
      .resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
    return {
      ok: true,
      data: { thumbBuffer, thumbMediaType: 'image/webp' },
    };
  } catch {
    return {
      ok: false,
      code: 'CORRUPT_IMAGE',
      message: 'Could not decode image pixels. Upload a valid JPEG, PNG or WebP photo.',
    };
  }
}
