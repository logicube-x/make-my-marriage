import 'server-only';
import { createHmac } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { PhotoMediaType, PhotoViewMode } from '@/modules/gallery/photo.types';

export type StorageMode = 's3' | 'mock' | 'unconfigured';

export type PresignedPut = {
  url: string;
  expiresAt: Date;
};

export type PresignedGet = {
  url: string;
  expiresAt: Date;
};

export interface ObjectStorage {
  readonly mode: Exclude<StorageMode, 'unconfigured'>;
  createPresignedPut(
    key: string,
    contentType: PhotoMediaType,
    maxBytes: number,
    expiresInSeconds: number,
  ): Promise<PresignedPut>;
  createPresignedGet(
    key: string,
    view: PhotoViewMode,
    filename: string,
    expiresInSeconds: number,
  ): Promise<PresignedGet>;
  getObjectBytes(key: string, maxBytes: number): Promise<Buffer | null>;
  putObjectBytes(key: string, bytes: Buffer, contentType: PhotoMediaType): Promise<void>;
  deleteObject(key: string): Promise<boolean>;
}

export type S3StorageConfig = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

function inferRegionFromEndpoint(endpoint: string): string | null {
  const b2Match = endpoint.match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i);
  if (b2Match?.[1]) return b2Match[1].toLowerCase();
  if (/r2\.cloudflarestorage\.com/i.test(endpoint)) return 'auto';
  return null;
}

/**
 * Resolve Backblaze B2 (preferred S3-compatible env vars: STORAGE_*) or fallback R2_* settings.
 * Returns null when credentials are incomplete.
 */
export function resolveS3Config(): S3StorageConfig | null {
  const rawEndpoint = process.env.STORAGE_ENDPOINT?.trim();
  const bucket = process.env.STORAGE_BUCKET?.trim();
  const accessKeyId = process.env.STORAGE_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.STORAGE_SECRET_ACCESS_KEY?.trim();

  if (rawEndpoint && bucket && accessKeyId && secretAccessKey) {
    const endpoint = rawEndpoint.replace(/\/+$/, '');
    const region =
      process.env.STORAGE_REGION?.trim() || inferRegionFromEndpoint(endpoint) || 'us-west-004';
    return { endpoint, region, bucket, accessKeyId, secretAccessKey };
  }

  const r2Account = process.env.R2_ACCOUNT_ID?.trim();
  const r2Bucket = process.env.R2_BUCKET?.trim();
  const r2Key = process.env.R2_ACCESS_KEY_ID?.trim();
  const r2Secret = process.env.R2_SECRET_ACCESS_KEY?.trim();
  if (r2Account && r2Bucket && r2Key && r2Secret) {
    return {
      endpoint: `https://${r2Account}.r2.cloudflarestorage.com`,
      region: 'auto',
      bucket: r2Bucket,
      accessKeyId: r2Key,
      secretAccessKey: r2Secret,
    };
  }

  return null;
}

export function s3Configured(): boolean {
  return resolveS3Config() !== null;
}

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
}

export function photoStorageMode(): StorageMode {
  if (s3Configured()) return 's3';
  if (!isProductionRuntime()) return 'mock';
  return 'unconfigured';
}

function safeDownloadFilename(filename: string): string {
  const cleaned = filename.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120);
  return cleaned || 'wedding-photo.jpg';
}

function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { name?: string; Code?: string }).name ?? (err as { Code?: string }).Code;
  const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
  return code === 'NoSuchKey' || code === 'NotFound' || status === 404;
}

async function readStreamWithLimit(body: unknown, maxBytes: number): Promise<Buffer> {
  if (!body || typeof body !== 'object') return Buffer.alloc(0);
  if (Symbol.asyncIterator in body) {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of body as AsyncIterable<Uint8Array>) {
      const buf = Buffer.from(chunk);
      total += buf.length;
      if (total > maxBytes) {
        throw new Error('OBJECT_TOO_LARGE');
      }
      chunks.push(buf);
    }
    return Buffer.concat(chunks);
  }
  if (
    'transformToByteArray' in body &&
    typeof (body as { transformToByteArray?: unknown }).transformToByteArray === 'function'
  ) {
    const bytes = await (
      body as { transformToByteArray: () => Promise<Uint8Array> }
    ).transformToByteArray();
    if (bytes.byteLength > maxBytes) throw new Error('OBJECT_TOO_LARGE');
    return Buffer.from(bytes);
  }
  throw new Error('UNREADABLE_STORAGE_BODY');
}

const s3Cache = globalThis as typeof globalThis & {
  __mmmS3ClientKey?: string;
  __mmmS3Client?: S3Client;
};

function getS3Client(config: S3StorageConfig): S3Client {
  const cacheKey = `${config.endpoint}|${config.region}|${config.accessKeyId}`;
  if (s3Cache.__mmmS3Client && s3Cache.__mmmS3ClientKey === cacheKey) {
    return s3Cache.__mmmS3Client;
  }
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    forcePathStyle: true,
    // Required for smooth presigned PUT/GET compatibility with Backblaze B2 and Cloudflare R2.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  s3Cache.__mmmS3Client = client;
  s3Cache.__mmmS3ClientKey = cacheKey;
  return client;
}

/**
 * Private S3-compatible object storage adapter (Backblaze B2 primary; Cloudflare R2 compatible).
 * Buckets must stay strictly private — access is granted solely through short-lived signed URLs.
 */
export function createS3Storage(config: S3StorageConfig): ObjectStorage {
  const client = getS3Client(config);

  return {
    mode: 's3',
    async createPresignedPut(key, contentType, _maxBytes, expiresInSeconds) {
      const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);
      const command = new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        ContentType: contentType,
      });
      const url = await getSignedUrl(client, command, { expiresIn: expiresInSeconds });
      return { url, expiresAt };
    },
    async createPresignedGet(key, view, filename, expiresInSeconds) {
      const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);
      const safeName = safeDownloadFilename(filename);
      const command = new GetObjectCommand({
        Bucket: config.bucket,
        Key: key,
        ResponseContentDisposition:
          view === 'DOWNLOAD' ? `attachment; filename="${safeName}"` : 'inline',
      });
      const url = await getSignedUrl(client, command, { expiresIn: expiresInSeconds });
      return { url, expiresAt };
    },
    async getObjectBytes(key, maxBytes) {
      try {
        const res = await client.send(
          new GetObjectCommand({
            Bucket: config.bucket,
            Key: key,
          }),
        );
        if (res.ContentLength != null && res.ContentLength > maxBytes) {
          throw new Error('OBJECT_TOO_LARGE');
        }
        return await readStreamWithLimit(res.Body, maxBytes);
      } catch (err) {
        if (isNotFoundError(err)) return null;
        throw err;
      }
    },
    async putObjectBytes(key, bytes, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: bytes,
          ContentType: contentType,
        }),
      );
    },
    async deleteObject(key) {
      try {
        await client.send(
          new DeleteObjectCommand({
            Bucket: config.bucket,
            Key: key,
          }),
        );
        return true;
      } catch (err) {
        if (isNotFoundError(err)) return true;
        return false;
      }
    },
  };
}

const mockStore = globalThis as typeof globalThis & {
  __mmmMockObjects?: Map<string, { bytes: Buffer; contentType: PhotoMediaType }>;
  __mmmFailDeletes?: Set<string>;
};

function getMockMap() {
  mockStore.__mmmMockObjects ??= new Map();
  return mockStore.__mmmMockObjects;
}

function mockSign(action: string, key: string, expMs: number): string {
  return createHmac('sha256', 'dev-mock-storage-only')
    .update(`${action}:${key}:${expMs}`)
    .digest('base64url')
    .slice(0, 24);
}

/**
 * Development- and test-only in-memory storage adapter.
 * Refuses to run in production or on Vercel so private photos are never kept in memory live.
 */
export function createMockStorage(): ObjectStorage {
  if (isProductionRuntime()) {
    throw new Error('Mock photo storage is disabled in production.');
  }
  const objects = getMockMap();

  return {
    mode: 'mock',
    async createPresignedPut(key, _contentType, _maxBytes, expiresInSeconds) {
      const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);
      const sig = mockSign('PUT', key, expiresAt.getTime());
      return {
        url: `mock-r2://upload/${encodeURIComponent(key)}?exp=${expiresAt.getTime()}&sig=${sig}`,
        expiresAt,
      };
    },
    async createPresignedGet(key, view, filename, expiresInSeconds) {
      const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);
      const sig = mockSign(`GET:${view}`, key, expiresAt.getTime());
      const disp = view === 'DOWNLOAD' ? `&download=${encodeURIComponent(filename)}` : '';
      return {
        url: `mock-r2://read/${encodeURIComponent(key)}?view=${view}&exp=${expiresAt.getTime()}&sig=${sig}${disp}`,
        expiresAt,
      };
    },
    async getObjectBytes(key, maxBytes) {
      const entry = objects.get(key);
      if (!entry) return null;
      if (entry.bytes.length > maxBytes) {
        throw new Error('OBJECT_TOO_LARGE');
      }
      return Buffer.from(entry.bytes);
    },
    async putObjectBytes(key, bytes, contentType) {
      objects.set(key, { bytes: Buffer.from(bytes), contentType });
    },
    async deleteObject(key) {
      if (mockStore.__mmmFailDeletes?.has(key)) return false;
      objects.delete(key);
      return true;
    },
  };
}

/**
 * Test helper for simulating storage outages during cleanup verification.
 */
export function setMockDeleteFailure(key: string, shouldFail: boolean) {
  if (isProductionRuntime()) {
    throw new Error('Mock photo storage is disabled in production.');
  }
  mockStore.__mmmFailDeletes ??= new Set();
  if (shouldFail) mockStore.__mmmFailDeletes.add(key);
  else mockStore.__mmmFailDeletes.delete(key);
}

export function clearMockStorage() {
  if (isProductionRuntime()) return;
  mockStore.__mmmMockObjects?.clear();
  mockStore.__mmmFailDeletes?.clear();
}

export function getPhotoStorage(): ObjectStorage | null {
  const s3Config = resolveS3Config();
  if (s3Config) {
    return createS3Storage(s3Config);
  }
  if (!isProductionRuntime()) {
    return createMockStorage();
  }
  return null;
}
