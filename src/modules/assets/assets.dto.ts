import { z } from 'zod';

export const assetOperationalStatuses = [
  'OPERATIVO',
  'EN_MANTENIMIENTO',
  'DE_BAJA',
  'FUERA_DE_SERVICIO',
] as const;

export const createAssetSchema = z.object({
  codigo_activo: z.string().trim().min(2).max(50),
  nombre_equipo: z.string().trim().min(2).max(100),
  categoria: z.string().trim().min(2).max(50),
  marca: z.string().trim().max(50).optional().nullable(),
  modelo: z.string().trim().max(50).optional().nullable(),
  serie: z.string().trim().max(100).optional().nullable(),
  id_departamento: z.coerce.number().int().positive(),
  id_empleado_responsable: z.coerce.number().int().positive().nullable().optional(),
  estado_operativo: z.enum(assetOperationalStatuses).optional(),
  activo: z.boolean().optional(),
  fecha_ingreso: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha esperado: YYYY-MM-DD')
    .optional()
    .nullable(),
});

export const updateAssetSchema = createAssetSchema.partial();

export const listAssetsQuerySchema = z.object({
  id_departamento: z.coerce.number().int().positive().optional(),
  categoria: z.string().trim().max(50).optional(),
  estado_operativo: z.enum(assetOperationalStatuses).optional(),
  activo: z.enum(['true', 'false']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

export const assetIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type CreateAssetDto = z.infer<typeof createAssetSchema>;
export type UpdateAssetDto = z.infer<typeof updateAssetSchema>;
export type ListAssetsQuery = z.infer<typeof listAssetsQuerySchema>;
