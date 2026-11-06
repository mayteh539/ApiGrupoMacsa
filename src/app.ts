import fs from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/environment';
import { swaggerDocument } from './config/swagger';
import { apiRateLimiter } from './middlewares/rate-limit.middleware';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import { ticketsUploadDir, uploadsRoot } from './middlewares/upload.middleware';
import { apiRouter } from './routes';
import { logger } from './shared/logger';

function resolveCorsOrigin(): boolean | string[] {
  if (env.CORS_ORIGINS.trim() === '*') return true;
  return env.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function createApp(): Express {
  fs.mkdirSync(ticketsUploadDir, { recursive: true });

  const apkDir = path.resolve(process.cwd(), 'apk');
  fs.mkdirSync(apkDir, { recursive: true });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: resolveCorsOrigin(),
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    }),
  );

  app.use(
    pinoHttp({
      logger,
      autoLogging: {
        ignore: (req) => req.url === `${env.API_PREFIX}/health`,
      },
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  app.use(
    '/uploads',
    express.static(uploadsRoot, {
      maxAge: '7d',
      fallthrough: true,
    }),
  );

  app.use(
    '/apk',
    express.static(apkDir, {
      maxAge: '1h',
      fallthrough: true,
    }),
  );

  app.get('/', (_req, res) => {
    res.status(200).json({
      name: 'API de Tickets - Grupo Macsa',
      version: '1.0.0',
      docs: `${env.API_PREFIX}/docs`,
      health: `${env.API_PREFIX}/health`,
      apk: '/apk/MacsaTickets-v1.0.0.apk',
    });
  });

  app.use(
    `${env.API_PREFIX}/docs`,
    swaggerUi.serve,
    swaggerUi.setup(swaggerDocument, {
      customSiteTitle: 'API Tickets Grupo Macsa',
    }),
  );

  app.use(env.API_PREFIX, apiRateLimiter, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
