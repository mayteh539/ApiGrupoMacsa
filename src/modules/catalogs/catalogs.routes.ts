import { Router } from 'express';
import { ROLES } from '../../constants/roles.constant';
import { authenticate, authorize } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../shared/http';
import * as controller from './catalogs.controller';
import {
  categoryIdParamSchema,
  createCategorySchema,
  createDepartmentSchema,
  departmentIdParamSchema,
  updateCategorySchema,
  updateDepartmentSchema,
} from './catalogs.dto';

/** Catalogos de solo lectura para cualquier usuario autenticado. */
export const ticketCatalogRouter = Router();
ticketCatalogRouter.use(authenticate);
ticketCatalogRouter.get('/', asyncHandler(controller.getTicketCatalog));

export const departmentsRouter = Router();
departmentsRouter.use(authenticate);

departmentsRouter.get('/', asyncHandler(controller.listDepartments));
departmentsRouter.post(
  '/',
  authorize(ROLES.ADMIN_IT),
  validate({ body: createDepartmentSchema }),
  asyncHandler(controller.createDepartment),
);
departmentsRouter.patch(
  '/:id',
  authorize(ROLES.ADMIN_IT),
  validate({ params: departmentIdParamSchema, body: updateDepartmentSchema }),
  asyncHandler(controller.updateDepartment),
);

export const categoriesRouter = Router();
categoriesRouter.use(authenticate);

categoriesRouter.get('/', asyncHandler(controller.listCategories));
categoriesRouter.post(
  '/',
  authorize(ROLES.ADMIN_IT),
  validate({ body: createCategorySchema }),
  asyncHandler(controller.createCategory),
);
categoriesRouter.patch(
  '/:id',
  authorize(ROLES.ADMIN_IT),
  validate({ params: categoryIdParamSchema, body: updateCategorySchema }),
  asyncHandler(controller.updateCategory),
);
