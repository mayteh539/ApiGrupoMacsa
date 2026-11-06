import { z } from 'zod';

export const createSurveySchema = z.object({
  soluciono_problema: z.boolean(),
  nivel_satisfaccion: z.coerce
    .number()
    .int()
    .min(1, 'La calificacion minima es 1')
    .max(5, 'La calificacion maxima es 5'),
  comentarios: z.string().trim().max(2000).optional().nullable(),
});

export const surveyTicketParamSchema = z.object({
  id_ticket: z.coerce.number().int().positive(),
});

export type CreateSurveyDto = z.infer<typeof createSurveySchema>;
