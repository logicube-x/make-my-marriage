import { connectMongoDB } from '../src/server/mongodb.ts';

let connection;
try {
  connection = await connectMongoDB();
  const households = connection.collection('households');
  await households.createIndex({ weddingId: 1, nameKey: 1, _id: 1 });
  await households.createIndex({ weddingId: 1, 'replies.eventId': 1 });
  console.log('Household indexes ready.');
} catch {
  console.error('Could not create household indexes. Check access and existing indexes.');
  process.exitCode = 1;
} finally {
  await connection?.close();
}
