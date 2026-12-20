import { Router } from 'express';
import {
  createCustomer,
  getCustomerDetails,
  listCustomers,
  upsertCustomerSchema,
} from '../controllers/customerController.js';
import { authenticate } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';

export const customerRouter = Router();

customerRouter.use(authenticate);
customerRouter.get('/', listCustomers);
customerRouter.post('/', validateBody(upsertCustomerSchema), createCustomer);
customerRouter.get('/:id', getCustomerDetails);
