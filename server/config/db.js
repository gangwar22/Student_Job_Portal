import mongoose from 'mongoose';

let memoryServer = null;

function isPlaceholderUri(uri) {
  if (!uri || !String(uri).trim()) return true;
  const s = String(uri);
  return s.includes('<username>') || s.includes('<password>') || s.includes('<cluster>');
}

/**
 * Connect to MongoDB (Atlas/configured URI, or automatic local MongoMemoryServer for demo).
 */
export async function connectDB(uri) {
  mongoose.set('strictQuery', true);

  let targetUri = uri;
  if (isPlaceholderUri(uri)) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create({
      instance: { dbName: 'rozgar' },
    });
    targetUri = memoryServer.getUri();
    console.log('[DB] MONGODB_URI not set — started local MongoMemoryServer for end-to-end testing.');
  }

  const conn = await mongoose.connect(targetUri);
  console.log(`MongoDB connected: ${conn.connection.host}`);
  return conn;
}
