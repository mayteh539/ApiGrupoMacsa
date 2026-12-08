import type { Request, Response } from 'express';
import type { CreateSurveyDto } from './survey.dto';
import * as surveyService from './survey.service';

export async function getByTicket(req: Request, res: Response): Promise<void> {
  const { id_ticket } = req.validated.params as { id_ticket: number };
  const survey = await surveyService.getSurvey(id_ticket);

  if (!survey) {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'El ticket no tiene encuesta registrada' },
    });
    return;
  }

  res.status(200).json({ survey });
}

export async function submit(req: Request, res: Response): Promise<void> {
  const { id_ticket } = req.validated.params as { id_ticket: number };
  const survey = await surveyService.submitSurvey(
    req.user!,
    id_ticket,
    req.validated.body as CreateSurveyDto,
    req.file,
  );
  res.status(201).json({ survey });
}
