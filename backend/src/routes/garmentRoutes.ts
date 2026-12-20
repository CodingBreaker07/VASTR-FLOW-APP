import { Router } from 'express';
import {
  adjustGarmentStock,
  adjustStockSchema,
  createGarment,
  createGarmentSchema,
  listGarments,
  listLowStockAlerts,
  lookupByBarcodeOrSku,
} from '../controllers/garmentController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';

export const garmentRouter = Router();

garmentRouter.use(authenticate);
garmentRouter.get('/', listGarments);
garmentRouter.get('/alerts/low-stock', listLowStockAlerts);
garmentRouter.get('/lookup/:code', lookupByBarcodeOrSku);
garmentRouter.post('/', requireRole('OWNER', 'MANAGER'), validateBody(createGarmentSchema), createGarment);
garmentRouter.post(
  '/:id/stock',
  requireRole('OWNER', 'MANAGER'),
  validateBody(adjustStockSchema),
  adjustGarmentStock
);
