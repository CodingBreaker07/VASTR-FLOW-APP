import { Router } from 'express';
import { getStoreReport, reportQuerySchema } from '../controllers/reportController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validateQuery } from '../middlewares/validate.js';

export const reportRouter = Router();

reportRouter.use(authenticate);
reportRouter.get('/', requireRole('OWNER', 'MANAGER'), validateQuery(reportQuerySchema), getStoreReport);
