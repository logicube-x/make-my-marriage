import 'server-only';
import { cleanupExpiredPhotos } from '@/modules/gallery/photo.service';
import { photoStorageMode, type StorageMode } from '@/server/integrations/r2/storage';

const BATCH_LIMIT = 50;
const MAX_BATCHES_PER_RUN = 4;
const MAX_DURATION_MS = 20_000;

export type PhotoCleanupSummary = {
  storageMode: StorageMode;
  batches: number;
  checked: number;
  deleted: number;
  retained: number;
};

/**
 * Bounded scheduled cleanup for expired photos:
 * removes 24h abandoned uploads, 7d rejected guest photos, manually removed photos,
 * and 6m expired wedding galleries from object storage, keeping Atlas keys if deletion fails.
 */
export async function runPhotoCleanupJob(now: Date = new Date()): Promise<PhotoCleanupSummary> {
  const storageMode = photoStorageMode();
  if (storageMode === 'unconfigured') {
    return { storageMode, batches: 0, checked: 0, deleted: 0, retained: 0 };
  }

  const startedAt = Date.now();
  let batches = 0;
  let checked = 0;
  let deleted = 0;
  let retained = 0;

  while (batches < MAX_BATCHES_PER_RUN && Date.now() - startedAt < MAX_DURATION_MS) {
    const result = await cleanupExpiredPhotos(now, BATCH_LIMIT);
    batches += 1;
    checked += result.checked;
    deleted += result.deleted;
    retained += result.retained;

    // Stop early when the queue is drained or when storage failures prevent progress.
    if (result.checked < BATCH_LIMIT || (result.deleted === 0 && result.retained > 0)) {
      break;
    }
  }

  return { storageMode, batches, checked, deleted, retained };
}
