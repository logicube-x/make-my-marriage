import { connectMongoDB } from '../src/server/mongodb.ts';

let connection;
try {
  connection = await connectMongoDB();
  const members = connection.collection('memberships');
  await members.createIndex({ userId: 1 }, { unique: true });
  await members.createIndex({ weddingId: 1, role: 1 });
  console.log('Wedding membership indexes ready.');
} catch {
  console.error(
    'Could not create membership indexes. Check access, duplicate memberships and existing indexes.',
  );
  process.exitCode = 1;
} finally {
  await connection?.close();
}
