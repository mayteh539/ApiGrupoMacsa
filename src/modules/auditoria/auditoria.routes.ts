import { Router } from 'express';
import { ROLES } from '../../constants/roles.constant';
import { authenticate, authorize } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../shared/http';
import * as controller from './auditoria.controller';
import { listAuditQuerySchema } from './auditoria.dto';

export const auditoriaRouter = Router();

auditoriaRouter.use(
  authenticate,
  authorize(ROLES.ADMIN_IT, ROLES.AUDITOR),
);

/** Historial global de acciones y eliminaciones: administrador y auditor (solo lectura). */
auditoriaRouter.get(
  '/',
  validate({ query: listAuditQuerySchema }),
  asyncHandler(controller.list),
);
