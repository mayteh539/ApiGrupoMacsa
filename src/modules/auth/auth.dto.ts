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

export type LoginDto = z.infer<typeof loginSchema>;
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;
