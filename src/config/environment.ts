import 'dotenv/config';
import { z } from 'zod';

const booleanFromEnv = z
  .union([z.boolean(), z.string()])
  .transform((value) =>
    typeof value === 'boolean'
      ? value
      : ['true', '1', 'yes', 'si', 's'].includes(value.trim().toLowerCase()),
  );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default('0.0.0.0'),
  API_PREFIX: z.string().default('/api'),
  LOG_LEVEL: z.string().default('info'),
  CORS_ORIGINS: z.string().default('*'),
  PUBLIC_BASE_URL: z.string().default('http://localhost:3000'),

  DB_SERVER: z.string().default('localhost'),
  DB_PORT: z.coerce.number().int().positive().default(1433),
  DB_NAME: z.string().default('DB_MACSA_TICKETS'),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string(),
  DB_ENCRYPT: booleanFromEnv.default(false),
  DB_TRUST_SERVER_CERTIFICATE: booleanFromEnv.default(true),
  DB_POOL_MAX: z.coerce.number().int().positive().default(20),
  DB_POOL_MIN: z.coerce.number().int().nonnegative().default(2),
  DB_APP_LOGIN_PASSWORD: z.string().min(8).optional(),
  ADMIN_DEMO_PASSWORD: z.string().min(8).optional(),
  TECNICO_DEMO_PASSWORD: z.string().min(8).optional(),
  USUARIO_DEMO_PASSWORD: z.string().min(8).optional(),
  AUDITOR_DEMO_PASSWORD: z.string().min(8).optional(),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().default('8h'),

  UPLOAD_DIR: z.string().default('uploads/tickets'),
  MAX_UPLOAD_MB: z.coerce.number().int().positive().default(5),
  APK_FILE_NAME: z.string().default('MacsaTickets-v1.0.0.apk'),

  // FCM es opcional: sin estas variables la API sigue notificando por Socket.io.
  FCM_ENABLED: booleanFromEnv.default(false),
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  GOOGLE_APPLICATION_CREDENTIALS: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(`Variables de entorno invalidas:\n${issues}`);
}

export const env = parsed.data;

export const isProduction = env.NODE_ENV === 'production';
