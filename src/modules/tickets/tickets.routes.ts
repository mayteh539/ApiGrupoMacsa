import { Router } from 'express';
import { ROLES } from '../../constants/roles.constant';
import { authenticate, authorize } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { uploadTicketImage } from '../../middlewares/upload.middleware';
import { asyncHandler } from '../../shared/http';
import * as controller from './tickets.controller';
import {
  addNoteSchema,
  assignTicketSchema,
  changeStatusSchema,
  conformitySchema,
  createTicketSchema,
  deleteTicketSchema,
  listTicketsQuerySchema,
  pauseTicketSchema,
  resumeTicketSchema,
  ticketIdParamSchema,
} from './tickets.dto';

export const ticketsRouter = Router();
ticketsRouter.use(authenticate);

ticketsRouter.get(
  '/',
  validate({ query: listTicketsQuerySchema }),
  asyncHandler(controller.list),
);

ticketsRouter.get('/resumen', asyncHandler(controller.mySummary));
ticketsRouter.get('/actividad', asyncHandler(controller.systemActivity));

ticketsRouter.get(
  '/:id',
  validate({ params: ticketIdParamSchema }),
  asyncHandler(controller.getById),
);

ticketsRouter.post(
  '/',
  authorize(ROLES.ADMIN_IT, ROLES.SOLICITANTE),
  uploadTicketImage.array('imagen', 5),
  validate({ body: createTicketSchema }),
  asyncHandler(controller.create),
);

ticketsRouter.patch(
  '/:id/asignar',
  authorize(ROLES.ADMIN_IT, ROLES.TECNICO_IT),
  validate({ params: ticketIdParamSchema, body: assignTicketSchema }),
  asyncHandler(controller.assign),
);

ticketsRouter.patch(
  '/:id/estado',
  authorize(ROLES.ADMIN_IT, ROLES.TECNICO_IT, ROLES.SOLICITANTE),
  validate({ params: ticketIdParamSchema, body: changeStatusSchema }),
  asyncHandler(controller.changeStatus),
);

ticketsRouter.patch(
  '/:id/pausar',
  authorize(ROLES.ADMIN_IT, ROLES.TECNICO_IT),
  validate({ params: ticketIdParamSchema, body: pauseTicketSchema }),
  asyncHandler(controller.pause),
);

ticketsRouter.patch(
  '/:id/reanudar',
  authorize(ROLES.ADMIN_IT, ROLES.TECNICO_IT),
  validate({ params: ticketIdParamSchema, body: resumeTicketSchema }),
  asyncHandler(controller.resume),
);

ticketsRouter.post(
  '/:id/conformidad',
  authorize(ROLES.SOLICITANTE),
  validate({ params: ticketIdParamSchema, body: conformitySchema }),
  asyncHandler(controller.registerConformity),
);

ticketsRouter.post(
  '/:id/notas',
  authorize(ROLES.ADMIN_IT, ROLES.TECNICO_IT),
  validate({ params: ticketIdParamSchema, body: addNoteSchema }),
  asyncHandler(controller.addNote),
);

ticketsRouter.post(
  '/:id/adjuntos',
  uploadTicketImage.single('imagen'),
  validate({ params: ticketIdParamSchema }),
  asyncHandler(controller.addAttachment),
);

/** Baja logica auditada: administrador, tecnico asignado o solicitante dueno. */
ticketsRouter.delete(
  '/:id',
  authorize(ROLES.ADMIN_IT, ROLES.TECNICO_IT, ROLES.SOLICITANTE),
  validate({ params: ticketIdParamSchema, body: deleteTicketSchema }),
  asyncHandler(controller.remove),
);
