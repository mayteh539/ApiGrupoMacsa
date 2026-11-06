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
  createTicketSchema,
  listTicketsQuerySchema,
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

ticketsRouter.get(
  '/:id',
  validate({ params: ticketIdParamSchema }),
  asyncHandler(controller.getById),
);

ticketsRouter.post(
  '/',
  uploadTicketImage.single('imagen'),
  validate({ body: createTicketSchema }),
  asyncHandler(controller.create),
);

ticketsRouter.patch(
  '/:id/asignar',
  authorize(ROLES.ADMIN_IT),
  validate({ params: ticketIdParamSchema, body: assignTicketSchema }),
  asyncHandler(controller.assign),
);

ticketsRouter.patch(
  '/:id/estado',
  authorize(ROLES.ADMIN_IT, ROLES.TECNICO_IT, ROLES.SOLICITANTE),
  validate({ params: ticketIdParamSchema, body: changeStatusSchema }),
  asyncHandler(controller.changeStatus),
);

ticketsRouter.post(
  '/:id/notas',
  validate({ params: ticketIdParamSchema, body: addNoteSchema }),
  asyncHandler(controller.addNote),
);

ticketsRouter.post(
  '/:id/adjuntos',
  uploadTicketImage.single('imagen'),
  validate({ params: ticketIdParamSchema }),
  asyncHandler(controller.addAttachment),
);
