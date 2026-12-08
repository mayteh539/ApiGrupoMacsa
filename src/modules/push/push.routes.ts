import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../shared/http';
import * as controller from './push.controller';
import { pushTokenSchema, registerPushTokenSchema } from './push.dto';

export const pushRouter = Router();
pushRouter.use(authenticate);

pushRouter.post(
  '/token',
  validate({ body: registerPushTokenSchema }),
  asyncHandler(controller.registerToken),
);

pushRouter.delete(
  '/token',
  validate({ body: pushTokenSchema }),
  asyncHandler(controller.removeToken),
);
