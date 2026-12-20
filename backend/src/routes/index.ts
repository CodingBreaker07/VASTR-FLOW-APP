import { Router } from 'express';
import { authRouter } from './authRoutes.js';
import { billingRouter } from './billingRoutes.js';
import { customerRouter } from './customerRoutes.js';
import { garmentRouter } from './garmentRoutes.js';
import { reportRouter } from './reportRoutes.js';
import { udhariRouter } from './udhariRoutes.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'vastraflow-api' });
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/garments', garmentRouter);
apiRouter.use('/billing', billingRouter);
apiRouter.use('/customers', customerRouter);
apiRouter.use('/udhari', udhariRouter);
apiRouter.use('/reports', reportRouter);
