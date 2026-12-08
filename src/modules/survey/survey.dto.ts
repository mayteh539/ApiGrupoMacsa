import { z } from 'zod';

/**
 * Los formularios multipart envian los booleanos como texto ("true"/"false").
 * Este preprocesador los convierte sin el riesgo de `z.coerce.boolean()`, que
 * interpretaria cualquier cadena no vacia (incluido "false") como true.
 */
const formBoolean = z.preprocess((value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalizado = value.trim().toLowerCase();
    if (normalizado === 'true' || normalizado === '1') return true;
    if (normalizado === 'false' || normalizado === '0') return false;
  }
  return value;
}, z.boolean());

export const createSurveySchema = z.object({
  soluciono_problema: formBoolean,
  nivel_satisfaccion: z.coerce
    .number()
    .int()
    .min(1, 'La calificacion minima es 1')
    .max(5, 'La calificacion maxima es 5'),
  comentarios: z.string().trim().max(2000).optional().nullable(),
  categoria: z.string().trim().max(50).optional().nullable(),
});

export const surveyTicketParamSchema = z.object({
  id_ticket: z.coerce.number().int().positive(),
});

export type CreateSurveyDto = z.infer<typeof createSurveySchema>;
