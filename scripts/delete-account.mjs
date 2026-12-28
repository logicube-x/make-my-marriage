import '../tests/register-hooks.mjs';
import { connectMongoDB } from '../src/server/mongodb.ts';
const { getPhotoStorage, photoStorageMode } =
  await import('../src/server/integrations/r2/storage.ts');

const args = process.argv.slice(2);
const confirm = args.includes('--confirm');
const allowProd = args.includes('--allow-prod');
const emails = args.filter((arg) => !arg.startsWith('--')).map((e) => e.trim().toLowerCase());

if (emails.length === 0) {
  console.error(
    'Usage: node ... scripts/delete-account.mjs <email1> [email2 ...] [--confirm] [--allow-prod]',
  );
  process.exit(1);
}

const dbName = process.env.MONGODB_DB_NAME ?? '';
if (!allowProd && !/dev|local|test/i.test(dbName)) {
  console.error(
    `Refusing to run against database "${dbName}" without --allow-prod (safety guard).`,
  );
  process.exit(1);
}

const db = await connectMongoDB();
const storageMode = photoStorageMode();
const storage = getPhotoStorage();

try {
  console.log(
    `Mode: ${confirm ? 'DELETE (LIVE)' : 'DRY RUN (no changes made)'} | Storage: ${storageMode} | DB: ${dbName}`,
  );

  for (const email of emails) {
    const user = await db.collection('users').findOne({ emailKey: email });
    if (!user) {
      console.log(`- ${email}: not found (skipped)`);
      continue;
    }

    const userId = user._id;
    const memberships = await db.collection('memberships').find({ userId }).toArray();
    const sessionsCount = await db.collection('sessions').countDocuments({ userId });

    console.log(`\nAccount: ${email} (${userId.toString()})`);
    console.log(`  sessions: ${sessionsCount}, memberships: ${memberships.length}`);

    const soloWeddingIds = [];
    for (const m of memberships) {
      const otherMembers = await db
        .collection('memberships')
        .countDocuments({ weddingId: m.weddingId, userId: { $ne: userId } });
      if (otherMembers > 0) {
        console.log(
          `  wedding ${m.weddingId.toString()}: SHARED with ${otherMembers} other member(s) — keeping wedding data, removing only this membership.`,
        );
      } else {
        soloWeddingIds.push(m.weddingId);
        const [events, tasks, expenses, households, grants, batches, photos] = await Promise.all([
          db.collection('events').countDocuments({ weddingId: m.weddingId }),
          db.collection('tasks').countDocuments({ weddingId: m.weddingId }),
          db.collection('expenses').countDocuments({ weddingId: m.weddingId }),
          db.collection('households').countDocuments({ weddingId: m.weddingId }),
          db.collection('accessGrants').countDocuments({ weddingId: m.weddingId }),
          db.collection('mailBatches').countDocuments({ weddingId: m.weddingId }),
          db.collection('photos').find({ weddingId: m.weddingId }).toArray(),
        ]);
        const storageKeys = photos.flatMap((p) =>
          [p.stagingKey, p.imageKey, p.thumbKey].filter(Boolean),
        );
        console.log(
          `  wedding ${m.weddingId.toString()} (solo): events=${events}, tasks=${tasks}, expenses=${expenses}, households=${households}, grants=${grants}, mailBatches=${batches}, photos=${photos.length} (${storageKeys.length} storage object(s))`,
        );
      }
    }

    if (!confirm) continue;

    for (const weddingId of soloWeddingIds) {
      const photos = await db.collection('photos').find({ weddingId }).toArray();
      const storageKeys = photos.flatMap((p) =>
        [p.stagingKey, p.imageKey, p.thumbKey].filter(Boolean),
      );
      if (storage && storageKeys.length > 0) {
        let deletedKeys = 0;
        let failedKeys = 0;
        for (const key of storageKeys) {
          const ok = await storage.deleteObject(key);
          if (ok) deletedKeys += 1;
          else failedKeys += 1;
        }
        console.log(
          `  storage cleanup for wedding ${weddingId.toString()}: deleted=${deletedKeys}, failed=${failedKeys}`,
        );
        if (failedKeys > 0) {
          throw new Error(
            `Aborting DB photo deletion for wedding ${weddingId.toString()} because ${failedKeys} storage object(s) failed to delete.`,
          );
        }
      }

      await Promise.all([
        db.collection('photos').deleteMany({ weddingId }),
        db.collection('mailBatches').deleteMany({ weddingId }),
        db.collection('accessGrants').deleteMany({ weddingId }),
        db.collection('households').deleteMany({ weddingId }),
        db.collection('expenses').deleteMany({ weddingId }),
        db.collection('tasks').deleteMany({ weddingId }),
        db.collection('events').deleteMany({ weddingId }),
        db.collection('weddings').deleteOne({ _id: weddingId }),
      ]);
      console.log(`  deleted wedding ${weddingId.toString()} and all owned collections.`);
    }

    await Promise.all([
      db.collection('memberships').deleteMany({ userId }),
      db.collection('sessions').deleteMany({ userId }),
      db.collection('users').deleteOne({ _id: userId }),
    ]);
    console.log(`  deleted user ${email}, memberships, and sessions.`);
  }

  if (!confirm) {
    console.log('\nDry run complete. Re-run with --confirm to execute deletion.');
  }
} finally {
  await db.client.close();
}
