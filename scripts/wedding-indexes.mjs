import { connectMongoDB } from '../src/server/mongodb.ts';

let connection;
try {
  connection = await connectMongoDB();
  const members = connection.collection('memberships');
  await members.createIndex({ userId: 1 }, { unique: true });
  await members.createIndex({ weddingId: 1, role: 1 });
  await connection.collection('events').createIndex({ weddingId: 1, startsAt: 1, _id: 1 });
  const tasks = connection.collection('tasks');
  await tasks.createIndex({ weddingId: 1, status: 1, dueOn: 1 });
  await tasks.createIndex(
    { weddingId: 1, templateKey: 1 },
    { unique: true, partialFilterExpression: { templateKey: { $type: 'string' } } },
  );
  await connection
    .collection('weddings')
    .createIndex(
      { 'site.slug': 1 },
      { unique: true, partialFilterExpression: { 'site.slug': { $type: 'string' } } },
    );
  console.log('Wedding, event, checklist and site indexes ready.');
} catch {
  console.error('Could not create wedding indexes. Check access, duplicates and existing indexes.');
  process.exitCode = 1;
} finally {
  await connection?.close();
}
