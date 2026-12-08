import { z } from 'zod';

export const registerPushTokenSchema = z.object({
  token: z.string().min(10).max(512),
  plataforma: z.enum(['android', 'ios']).default('android'),
});

export const pushTokenSchema = z.object({
  token: z.string().min(10).max(512),
});

export type RegisterPushTokenInput = z.infer<typeof registerPushTokenSchema>;
export type PushTokenInput = z.infer<typeof pushTokenSchema>;
