import { z } from 'zod';

export const reportQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).optional(),
  dias: z.coerce.number().int().positive().max(365).optional(),
});

export type ReportQuery = z.infer<typeof reportQuerySchema>;

/** Registro de una descarga generada en el cliente (PDF/Excel). */
export const reportExportSchema = z.object({
  formato: z.enum(['PDF', 'XLSX']),
  total: z.coerce.number().int().nonnegative().optional(),
  filtros: z.string().trim().max(500).optional(),
});

export type ReportExportDto = z.infer<typeof reportExportSchema>;
