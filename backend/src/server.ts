import { connectDatabase } from '../../database/config/connection.js';
import { createApp } from './app.js';
import { env } from './config/env.js';

async function bootstrap(): Promise<void> {
  await connectDatabase({ uri: env.mongodbUri });
  const app = createApp();
  app.listen(env.port, () => {
    console.log(`VastraFlow API server listening on port ${env.port} (${env.nodeEnv})`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
