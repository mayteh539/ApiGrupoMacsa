import { Router } from 'express';
import { ROLES } from '../../constants/roles.constant';
import { authenticate, authorize } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../shared/http';
import * as controller from './reports.controller';
import { reportExportSchema, reportQuerySchema } from './reports.dto';

export const reportsRouter = Router();
// Consulta y exportacion disponibles para administracion y auditoria.
// El resto de modulos sigue restringido a ADMIN_IT.
reportsRouter.use(authenticate, authorize(ROLES.ADMIN_IT, ROLES.AUDITOR));

reportsRouter.get('/dashboard', asyncHandler(controller.dashboard));
reportsRouter.get('/por-estado', asyncHandler(controller.byStatus));
reportsRouter.get('/por-prioridad', asyncHandler(controller.byPriority));
reportsRouter.get('/por-categoria', asyncHandler(controller.byCategory));
reportsRouter.get('/por-departamento', asyncHandler(controller.byDepartment));
reportsRouter.get(
  '/top-equipos',
  validate({ query: reportQuerySchema }),
  asyncHandler(controller.topEquipment),
);
reportsRouter.get(
  '/top-solicitantes',
  validate({ query: reportQuerySchema }),
  asyncHandler(controller.topRequesters),
);
reportsRouter.get('/tiempos-resolucion', asyncHandler(controller.resolutionTimes));
reportsRouter.get('/satisfaccion', asyncHandler(controller.satisfaction));
reportsRouter.get(
  '/tendencia',
  validate({ query: reportQuerySchema }),
  asyncHandler(controller.trend),
);
reportsRouter.get('/exportar-csv', asyncHandler(controller.exportCsv));
reportsRouter.post(
  '/exportacion',
  validate({ body: reportExportSchema }),
  asyncHandler(controller.registerExport),
);
