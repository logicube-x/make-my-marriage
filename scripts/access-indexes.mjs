import { connectMongoDB } from '../src/server/mongodb.ts';

let connection;
try {
  connection = await connectMongoDB();
  const grants = connection.collection('accessGrants');
  await grants.createIndex({ tokenDigest: 1 }, { unique: true });
  await grants.createIndex({ weddingId: 1, householdId: 1 });
  await grants.createIndex({ weddingId: 1, kind: 1, revokedAt: 1, usedAt: 1 });
  await grants.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  console.log('Access grant indexes ready.');
} catch {
  console.error('Could not create access grant indexes. Check access and duplicates.');
  process.exitCode = 1;
} finally {
  await connection?.close();
}
