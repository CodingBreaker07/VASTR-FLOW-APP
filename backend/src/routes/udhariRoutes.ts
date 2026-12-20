import { Router } from 'express';
import {
  getAgingSummary,
  logPaymentReminder,
  logReminderSchema,
  postUdhariPayment,
  udhariPaymentSchema,
} from '../controllers/udhariController.js';
import { authenticate } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';

export const udhariRouter = Router();

udhariRouter.use(authenticate);
udhariRouter.get('/aging', getAgingSummary);
udhariRouter.post('/payments', validateBody(udhariPaymentSchema), postUdhariPayment);
udhariRouter.post('/entries/:entryId/reminders', validateBody(logReminderSchema), logPaymentReminder);
