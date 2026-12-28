import 'server-only';
import { createHmac } from 'node:crypto';
import type { PhotoMediaType, PhotoViewMode } from '@/modules/gallery/photo.types';

export type StorageMode = 'r2' | 'mock' | 'unconfigured';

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

export function r2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
    process.env.R2_ACCESS_KEY_ID?.trim() &&
    process.env.R2_SECRET_ACCESS_KEY?.trim() &&
    process.env.R2_BUCKET?.trim(),
  );
}

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
}

export function photoStorageMode(): StorageMode {
  if (r2Configured()) return 'r2';
  if (!isProductionRuntime()) return 'mock';
  return 'unconfigured';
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
 * Test helper for simulating R2 outages during cleanup verification.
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
  if (r2Configured()) {
    // Live Cloudflare R2 SigV4 adapter activates once R2_* env vars and approved SDK are configured.
    return null;
  }
  if (!isProductionRuntime()) {
    return createMockStorage();
  }
  return null;
}
