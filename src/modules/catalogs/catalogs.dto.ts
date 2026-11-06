import { z } from 'zod';

export const departmentIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const createDepartmentSchema = z.object({
  nombre_departamento: z.string().trim().min(3).max(100),
  ubicacion_planta: z.string().trim().max(100).optional().nullable(),
  activo: z.boolean().optional(),
});

export const updateDepartmentSchema = createDepartmentSchema.partial();

export const categoryIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const createCategorySchema = z.object({
  nombre_categoria: z.string().trim().min(3).max(80),
  descripcion: z.string().trim().max(200).optional().nullable(),
  activo: z.boolean().optional(),
});

export const updateCategorySchema = createCategorySchema.partial();

export type CreateDepartmentDto = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentDto = z.infer<typeof updateDepartmentSchema>;
export type CreateCategoryDto = z.infer<typeof createCategorySchema>;
export type UpdateCategoryDto = z.infer<typeof updateCategorySchema>;
