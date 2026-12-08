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

// Catalogo liviano para el formulario de tickets: cualquier usuario autenticado
// puede consultarlo, pero no el inventario completo de equipos.
assetsRouter.get('/para-tickets', asyncHandler(controller.listForTickets));

assetsRouter.get(
  '/',
  authorize(ROLES.ADMIN_IT, ROLES.TECNICO_IT),
  validate({ query: listAssetsQuerySchema }),
  asyncHandler(controller.list),
);
assetsRouter.get(
  '/:id/historial',
  authorize(ROLES.ADMIN_IT, ROLES.TECNICO_IT),
  validate({ params: assetIdParamSchema }),
  asyncHandler(controller.history),
);
assetsRouter.get(
  '/:id',
  authorize(ROLES.ADMIN_IT, ROLES.TECNICO_IT),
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
