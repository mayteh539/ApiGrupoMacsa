import { z } from 'zod';

export const loginSchema = z.object({
  usuario: z.string().trim().min(1, 'El usuario es obligatorio').max(50),
  password: z.string().min(1, 'La contrasena es obligatoria').max(100),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'La contrasena actual es obligatoria'),
  newPassword: z
    .string()
    .min(8, 'La nueva contrasena debe tener al menos 8 caracteres')
    .max(100),
});

export const updateProfileSchema = z.object({
  nombre_completo: z
    .string()
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres')
    .max(150),
});

export const loginHistoryQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).optional(),
});

export type LoginDto = z.infer<typeof loginSchema>;
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;
export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;
export type LoginHistoryQuery = z.infer<typeof loginHistoryQuerySchema>;
