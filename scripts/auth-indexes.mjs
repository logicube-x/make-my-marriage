import { connectMongoDB } from '../src/server/mongodb.ts';

let connection;
try {
  connection = await connectMongoDB();
  const users = connection.collection('users');
  await users.createIndex({ emailKey: 1 }, { unique: true });
  await users.createIndex(
    { 'verification.digest': 1 },
    { unique: true, partialFilterExpression: { 'verification.digest': { $type: 'string' } } },
  );
  await users.createIndex(
    { 'passwordReset.digest': 1 },
    { unique: true, partialFilterExpression: { 'passwordReset.digest': { $type: 'string' } } },
  );
  await users.createIndex(
    { googleSub: 1 },
    { unique: true, partialFilterExpression: { googleSub: { $type: 'string' } } },
  );
  const sessions = connection.collection('sessions');
  await sessions.createIndex({ tokenDigest: 1 }, { unique: true });
  await sessions.createIndex({ userId: 1 });
  await sessions.createIndex({ grantId: 1 });
  await sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await connection
    .collection('authRateLimits')
    .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  console.log('Authentication indexes ready.');
} catch {
  console.error(
    'Could not create authentication indexes. Check MongoDB access, duplicate keys and existing indexes.',
  );
  process.exitCode = 1;
} finally {
  await connection?.close();
}
