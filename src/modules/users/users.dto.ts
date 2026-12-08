import { z } from 'zod';

export const userRoleSchema = z.enum([
  'ADMIN_IT',
  'TECNICO_IT',
  'SOLICITANTE',
  'AUDITOR',
]);

const usuarioSchema = z
  .string()
  .trim()
  .min(3, 'El usuario debe tener al menos 3 caracteres')
  .max(50)
  .regex(/^[a-zA-Z0-9._-]+$/, 'Solo se permiten letras, numeros, punto, guion y guion bajo');

export const userPermissionsSchema = z.object({
  puede_pausar: z.boolean().optional(),
  puede_reanudar: z.boolean().optional(),
  puede_reasignar: z.boolean().optional(),
  puede_resolver: z.boolean().optional(),
});

export const createUserSchema = z.object({
  id_empleado: z.coerce.number().int().positive().optional().nullable(),
  id_rol: z.coerce.number().int().positive(),
  id_departamento: z.coerce.number().int().positive(),
  nombre_completo: z.string().trim().min(3).max(120),
  usuario: usuarioSchema,
  password: z.string().min(8, 'La contrasena debe tener al menos 8 caracteres').max(100),
  correo: z.string().trim().email('Correo invalido').max(100).optional().nullable(),
  telefono: z.string().trim().max(20).optional().nullable(),
  permisos: userPermissionsSchema.optional(),
});

export const updateUserSchema = z.object({
  id_empleado: z.coerce.number().int().positive().optional().nullable(),
  id_rol: z.coerce.number().int().positive().optional(),
  id_departamento: z.coerce.number().int().positive().optional(),
  nombre_completo: z.string().trim().min(3).max(120).optional(),
  usuario: usuarioSchema.optional(),
  password: z.string().min(8).max(100).optional(),
  correo: z.string().trim().email('Correo invalido').max(100).optional().nullable(),
  telefono: z.string().trim().max(20).optional().nullable(),
  activo: z.boolean().optional(),
  permisos: userPermissionsSchema.optional(),
});

export const listUsersQuerySchema = z.object({
  rol: userRoleSchema.optional(),
  activo: z.enum(['true', 'false']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

export const userIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type CreateUserDto = z.infer<typeof createUserSchema>;
export type UpdateUserDto = z.infer<typeof updateUserSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type UserPermissionsDto = z.infer<typeof userPermissionsSchema>;
