import 'server-only';

import mongoose, { type Connection } from 'mongoose';

// Share the in-flight connection across requests and development reloads.
const cache = globalThis as typeof globalThis & {
  mongoConnection?: Promise<Connection>;
};

export async function connectMongoDB(): Promise<Connection> {
  const uri = process.env.MONGODB_URI?.trim();
  const dbName = process.env.MONGODB_DB_NAME?.trim();
  if (!uri || !dbName) {
    throw new Error('Set MONGODB_URI and MONGODB_DB_NAME before connecting to MongoDB.');
  }

  cache.mongoConnection ??= mongoose
    .connect(uri, {
      dbName,
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 10000,
      autoCreate: false,
      autoIndex: false,
    })
    .then(({ connection }) => {
      connection.once('close', () => {
        delete cache.mongoConnection;
      });
      return connection;
    })
    .catch((error: unknown) => {
      delete cache.mongoConnection;
      throw error;
    });

  return cache.mongoConnection;
}
