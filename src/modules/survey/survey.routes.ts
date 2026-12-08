import { Router } from 'express';
import { ROLES } from '../../constants/roles.constant';
import { authenticate, authorize } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { uploadTicketImage } from '../../middlewares/upload.middleware';
import { asyncHandler } from '../../shared/http';
import * as controller from './survey.controller';
import { createSurveySchema, surveyTicketParamSchema } from './survey.dto';

export const surveyRouter = Router();
surveyRouter.use(authenticate);

surveyRouter.get(
  '/:id_ticket',
  validate({ params: surveyTicketParamSchema }),
  asyncHandler(controller.getByTicket),
);

surveyRouter.post(
  '/:id_ticket',
  authorize(ROLES.SOLICITANTE),
  uploadTicketImage.single('imagen'),
  validate({ params: surveyTicketParamSchema, body: createSurveySchema }),
  asyncHandler(controller.submit),
);
