import { connectMongoDB } from '../src/server/mongodb.ts';

let connection;
try {
  connection = await connectMongoDB();
  const batches = connection.collection('mailBatches');
  await batches.createIndex({ weddingId: 1, campaignId: 1, sequence: 1 }, { unique: true });
  await batches.createIndex({ weddingId: 1, purpose: 1, createdAt: -1 });
  await batches.createIndex({ weddingId: 1, 'recipients.householdId': 1, state: 1 });
  await batches.createIndex({ purgeAt: 1 }, { expireAfterSeconds: 0 });
  console.log('Invitation email indexes ready.');
} catch {
  console.error('Could not create mail indexes. Check access and campaign duplicates.');
  process.exitCode = 1;
} finally {
  await connection?.close();
}
