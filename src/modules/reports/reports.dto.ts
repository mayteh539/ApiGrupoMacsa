import { z } from 'zod';

export const reportQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).optional(),
  dias: z.coerce.number().int().positive().max(365).optional(),
});

export type ReportQuery = z.infer<typeof reportQuerySchema>;
