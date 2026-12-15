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
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_IN_MEMORY_DB !== 'true') {
      throw new Error(
        'MONGODB_URI must be configured with a real MongoDB connection string in production (or set ALLOW_IN_MEMORY_DB=true for ephemeral demo mode).'
      );
    }
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create({
      instance: { dbName: 'rozgar' },
    });
    targetUri = memoryServer.getUri();
    console.log('[DB] MONGODB_URI not set — started local MongoMemoryServer for demo/dev.');
  }

  const conn = await mongoose.connect(targetUri, {
    serverSelectionTimeoutMS: 10000,
  });
  console.log(`MongoDB connected: ${conn.connection.host}`);
  return conn;
}

export async function closeDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
