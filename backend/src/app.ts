import express from 'express';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import {
  apiRateLimiter,
  enforceHttpsInProd,
  sanitizeNoSqlInput,
  securityHeaders,
  strictCors,
} from './middlewares/security.js';
import { apiRouter } from './routes/index.js';

export function createApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(enforceHttpsInProd);
  app.use(securityHeaders);
  app.use(strictCors);
  app.use(express.json({ limit: '256kb' }));
  app.use(sanitizeNoSqlInput);
  app.use('/api', apiRateLimiter, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
