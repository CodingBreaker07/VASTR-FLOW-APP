import { Router } from 'express';
import {
  createInvoice,
  createInvoiceSchema,
  downloadInvoicePdf,
  getInvoice,
  listInvoices,
  returnInvoice,
  returnInvoiceSchema,
} from '../controllers/billingController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';

export const billingRouter = Router();

billingRouter.use(authenticate);
billingRouter.get('/', listInvoices);
billingRouter.get('/:id', getInvoice);
billingRouter.get('/:id/pdf', downloadInvoicePdf);
billingRouter.post('/', validateBody(createInvoiceSchema), createInvoice);
billingRouter.post(
  '/:id/return',
  requireRole('OWNER', 'MANAGER'),
  validateBody(returnInvoiceSchema),
  returnInvoice
);
