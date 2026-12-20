import mongoose from 'mongoose';

export interface DbConnectionOptions {
  uri?: string;
  tls?: boolean;
  tlsCAFile?: string;
}

export async function connectDatabase(options: DbConnectionOptions = {}): Promise<typeof mongoose> {
  const uri = options.uri ?? process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is required');
  }

  mongoose.set('strictQuery', true);
  mongoose.set('sanitizeFilter', true);

  const useTls = options.tls ?? process.env.MONGODB_TLS === 'true';
  const tlsCAFile = options.tlsCAFile ?? process.env.MONGODB_TLS_CA_FILE;

  const connectOpts: mongoose.ConnectOptions = {
    maxPoolSize: 20,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 8000,
    socketTimeoutMS: 45000,
    ...(useTls
      ? {
          tls: true,
          ...(tlsCAFile ? { tlsCAFile } : {}),
        }
      : {}),
  };

  return mongoose.connect(uri, connectOpts);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
