import 'server-only';
import { connectMongoDB } from '@/server/mongodb';
import { digest } from '@/server/security/credentials';

const windowMs = 15 * 60 * 1000;

// The fixed window is part of the key. TTL cleanup never determines when a limit resets.
export async function limitAttempts(key: string, maximum: number) {
  const db = await connectMongoDB();
  const window = Math.floor(Date.now() / windowMs);
  const expiresAt = new Date((window + 1) * windowMs);
  const limits = db.collection<{ _id: string; attempts: number; expiresAt: Date }>(
    'authRateLimits',
  );
  const row = await limits.findOneAndUpdate(
    { _id: digest(window + ':' + key) },
    { $inc: { attempts: 1 }, $setOnInsert: { expiresAt } },
    { upsert: true, returnDocument: 'after' },
  );
  if (!row || row.attempts > maximum) {
    return Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 1000));
  }
  return 0;
}
