import { connectMongoDB } from '../src/server/mongodb.ts';

let connection;
try {
  connection = await connectMongoDB();
  const expenses = connection.collection('expenses');
  await expenses.createIndex({ weddingId: 1, requestId: 1 }, { unique: true });
  await expenses.createIndex({ weddingId: 1, paidAt: -1, _id: -1 });
  console.log('Expense indexes ready.');
} catch {
  console.error('Could not create expense indexes. Check access, duplicates and existing indexes.');
  process.exitCode = 1;
} finally {
  await connection?.close();
}
