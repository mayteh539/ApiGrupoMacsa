import { Router } from 'express';
import { ROLES } from '../../constants/roles.constant';
import { authenticate, authorize } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../shared/http';
import * as controller from './users.controller';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  userIdParamSchema,
} from './users.dto';

export const usersRouter = Router();

usersRouter.use(authenticate);

usersRouter.get(
  '/',
  authorize(ROLES.ADMIN_IT),
  validate({ query: listUsersQuerySchema }),
  asyncHandler(controller.list),
);
usersRouter.get(
  '/technicians',
  authorize(ROLES.ADMIN_IT),
  asyncHandler(controller.technicians),
);
usersRouter.get(
  '/roles',
  authorize(ROLES.ADMIN_IT),
  asyncHandler(controller.roles),
);
usersRouter.get(
  '/:id',
  authorize(ROLES.ADMIN_IT),
  validate({ params: userIdParamSchema }),
  asyncHandler(controller.getById),
);
usersRouter.post(
  '/',
  authorize(ROLES.ADMIN_IT),
  validate({ body: createUserSchema }),
  asyncHandler(controller.create),
);
usersRouter.patch(
  '/:id',
  authorize(ROLES.ADMIN_IT),
  validate({ params: userIdParamSchema, body: updateUserSchema }),
  asyncHandler(controller.update),
);
