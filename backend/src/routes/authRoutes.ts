import { Router } from 'express';
import {
  createStaffSchema,
  createStaffUser,
  login,
  loginSchema,
  logout,
  pushTokenSchema,
  refreshAccessToken,
  refreshSchema,
  registerPushToken,
} from '../controllers/authController.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { authRateLimiter } from '../middlewares/security.js';
import { validateBody } from '../middlewares/validate.js';

export const authRouter = Router();

authRouter.post('/login', authRateLimiter, validateBody(loginSchema), login);
authRouter.post('/refresh', authRateLimiter, validateBody(refreshSchema), refreshAccessToken);
authRouter.post('/logout', authenticate, logout);
authRouter.post('/push-token', authenticate, validateBody(pushTokenSchema), registerPushToken);
authRouter.post(
  '/users',
  authenticate,
  requireRole('OWNER'),
  validateBody(createStaffSchema),
  createStaffUser
);
