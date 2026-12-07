import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../shared/http';
import * as controller from './notifications.controller';
import { listNotificationsQuerySchema, notificationIdParamSchema } from './notifications.dto';

export const notificationsRouter = Router();
notificationsRouter.use(authenticate);

notificationsRouter.get(
  '/',
  validate({ query: listNotificationsQuerySchema }),
  asyncHandler(controller.list),
);

notificationsRouter.patch('/leidas', asyncHandler(controller.markAllAsRead));

notificationsRouter.patch(
  '/:id/leida',
  validate({ params: notificationIdParamSchema }),
  asyncHandler(controller.markAsRead),
);
