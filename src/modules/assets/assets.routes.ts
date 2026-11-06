import { Router } from 'express';
import { ROLES } from '../../constants/roles.constant';
import { authenticate, authorize } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../shared/http';
import * as controller from './assets.controller';
import {
  assetIdParamSchema,
  createAssetSchema,
  listAssetsQuerySchema,
  updateAssetSchema,
} from './assets.dto';

export const assetsRouter = Router();
assetsRouter.use(authenticate);

assetsRouter.get(
  '/',
  validate({ query: listAssetsQuerySchema }),
  asyncHandler(controller.list),
);
assetsRouter.get(
  '/:id',
  validate({ params: assetIdParamSchema }),
  asyncHandler(controller.getById),
);
assetsRouter.post(
  '/',
  authorize(ROLES.ADMIN_IT),
  validate({ body: createAssetSchema }),
  asyncHandler(controller.create),
);
assetsRouter.patch(
  '/:id',
  authorize(ROLES.ADMIN_IT),
  validate({ params: assetIdParamSchema, body: updateAssetSchema }),
  asyncHandler(controller.update),
);
assetsRouter.delete(
  '/:id',
  authorize(ROLES.ADMIN_IT),
  validate({ params: assetIdParamSchema }),
  asyncHandler(controller.remove),
);
