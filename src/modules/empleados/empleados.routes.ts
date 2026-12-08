import { Router } from 'express';
import { ROLES } from '../../constants/roles.constant';
import { authenticate, authorize } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../shared/http';
import * as controller from './empleados.controller';
import {
  createEmployeeSchema,
  employeeIdParamSchema,
  exportEmployeesQuerySchema,
  listEmployeesQuerySchema,
  updateEmployeeSchema,
} from './empleados.dto';

export const employeesRouter = Router();

employeesRouter.use(authenticate);

employeesRouter.get(
  '/',
  authorize(ROLES.ADMIN_IT),
  validate({ query: listEmployeesQuerySchema }),
  asyncHandler(controller.list),
);
employeesRouter.get(
  '/para-usuario',
  authorize(ROLES.ADMIN_IT),
  asyncHandler(controller.listForUser),
);
// Exportaciones disponibles para todos los roles autenticados.
// Deben ir antes de '/:id' para que no sean capturadas como un id.
employeesRouter.get(
  '/exportar-pdf',
  validate({ query: exportEmployeesQuerySchema }),
  asyncHandler(controller.exportPdf),
);
employeesRouter.get(
  '/exportar-xlsx',
  validate({ query: exportEmployeesQuerySchema }),
  asyncHandler(controller.exportXlsx),
);
employeesRouter.get(
  '/:id',
  authorize(ROLES.ADMIN_IT),
  validate({ params: employeeIdParamSchema }),
  asyncHandler(controller.getById),
);
employeesRouter.post(
  '/',
  authorize(ROLES.ADMIN_IT),
  validate({ body: createEmployeeSchema }),
  asyncHandler(controller.create),
);
employeesRouter.patch(
  '/:id',
  authorize(ROLES.ADMIN_IT),
  validate({ params: employeeIdParamSchema, body: updateEmployeeSchema }),
  asyncHandler(controller.update),
);
employeesRouter.delete(
  '/:id',
  authorize(ROLES.ADMIN_IT),
  validate({ params: employeeIdParamSchema }),
  asyncHandler(controller.deactivate),
);
