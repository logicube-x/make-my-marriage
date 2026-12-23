import { connectMongoDB } from '../src/server/mongodb.ts';

async function checkMongoDB() {
  const connection = await connectMongoDB();
  try {
    await connection.db.command({ ping: 1 });
    console.log('MongoDB ping succeeded.');
  } finally {
    await connection.close();
  }
}

try {
  await checkMongoDB();
} catch (error) {
  // Driver messages can contain connection details.
  if (!process.env.MONGODB_URI?.trim() || !process.env.MONGODB_DB_NAME?.trim()) {
    console.error('Set MONGODB_URI and MONGODB_DB_NAME in .env.local.');
  } else if (error.code === 18 || error.code === 8000) {
    console.error('MongoDB rejected the connection. Check the database user and credentials.');
  } else {
    console.error('MongoDB ping failed. Check the URI, cluster status and Atlas IP access list.');
  }
  process.exitCode = 1;
}
