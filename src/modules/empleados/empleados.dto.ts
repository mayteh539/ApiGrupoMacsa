import { z } from 'zod';

export const createEmployeeSchema = z.object({
  nombre: z.string().trim().min(3, 'El nombre debe tener al menos 3 caracteres').max(120),
  puesto: z.string().trim().min(2, 'El puesto debe tener al menos 2 caracteres').max(100),
  area_centro_costo: z.string().trim().min(2).max(100),
  es_personal_it: z.boolean().optional(),
  correo: z.string().trim().email('Correo invalido').max(100).optional().nullable(),
  telefono: z.string().trim().max(20).optional().nullable(),
  activo: z.boolean().optional(),
});

export const updateEmployeeSchema = createEmployeeSchema.partial();

export const listEmployeesQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  solo_it: z.enum(['true', 'false']).optional(),
  activo: z.enum(['true', 'false']).optional(),
  sin_usuario: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

/** Las exportaciones traen todos los empleados que coinciden, sin paginacion. */
export const exportEmployeesQuerySchema = listEmployeesQuerySchema.omit({
  page: true,
  limit: true,
});

export const employeeIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type CreateEmployeeDto = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeDto = z.infer<typeof updateEmployeeSchema>;
export type ListEmployeesQuery = z.infer<typeof listEmployeesQuerySchema>;
export type ExportEmployeesQuery = z.infer<typeof exportEmployeesQuerySchema>;
