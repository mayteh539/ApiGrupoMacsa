import { Router } from 'express';
import { asyncHandler } from '../../shared/http';
import { authenticate } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { loginRateLimiter } from '../../middlewares/rate-limit.middleware';
import { changePasswordSchema, loginSchema } from './auth.dto';
import * as controller from './auth.controller';

export const authRouter = Router();

authRouter.post(
  '/login',
  loginRateLimiter,
  validate({ body: loginSchema }),
  asyncHandler(controller.login),
);
authRouter.get('/me', authenticate, asyncHandler(controller.me));
authRouter.post(
  '/change-password',
  authenticate,
  validate({ body: changePasswordSchema }),
  asyncHandler(controller.changePassword),
);
authRouter.post('/logout', authenticate, controller.logout);
