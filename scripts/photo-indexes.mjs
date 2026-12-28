import { connectMongoDB } from '../src/server/mongodb.ts';

let connection;
try {
  connection = await connectMongoDB();
  const photos = connection.collection('photos');
  await photos.createIndex({ weddingId: 1, uploadId: 1 }, { unique: true });
  await photos.createIndex({ weddingId: 1, eventId: 1, status: 1, createdAt: -1, _id: -1 });
  await photos.createIndex({ weddingId: 1, status: 1, createdAt: 1 });
  // Normal index (NOT TTL): object keys must stay in Atlas until R2 deletion succeeds.
  await photos.createIndex({ purgeAt: 1 });
  console.log('Photo gallery indexes ready.');
} catch {
  console.error('Could not create photo gallery indexes. Check access and duplicates.');
  process.exitCode = 1;
} finally {
  await connection?.close();
}
