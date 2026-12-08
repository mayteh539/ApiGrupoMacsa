import { Router } from 'express';
import { asyncHandler } from '../../shared/http';
import { authenticate } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { loginRateLimiter } from '../../middlewares/rate-limit.middleware';
import { changePasswordSchema, loginHistoryQuerySchema, loginSchema, updateProfileSchema } from './auth.dto';
import * as controller from './auth.controller';

export const authRouter = Router();

authRouter.post(
  '/login',
  loginRateLimiter,
  validate({ body: loginSchema }),
  asyncHandler(controller.login),
);
authRouter.get('/me', authenticate, asyncHandler(controller.me));
authRouter.get(
  '/login-history',
  authenticate,
  validate({ query: loginHistoryQuerySchema }),
  asyncHandler(controller.loginHistory),
);
authRouter.patch(
  '/perfil',
  authenticate,
  validate({ body: updateProfileSchema }),
  asyncHandler(controller.updateProfile),
);
authRouter.post(
  '/change-password',
  authenticate,
  validate({ body: changePasswordSchema }),
  asyncHandler(controller.changePassword),
);
authRouter.post('/logout', authenticate, asyncHandler(controller.logout));
