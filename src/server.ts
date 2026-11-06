import http from 'node:http';
import { createApp } from './app';
import { closePool, healthCheck } from './config/database';
import { env } from './config/environment';
import { logger } from './shared/logger';
import { closeSocketServer, initSocketServer } from './sockets/socket.server';

async function main(): Promise<void> {
  const app = createApp();
  const server = http.createServer(app);

  initSocketServer(server);

  const databaseReady = await healthCheck();
  if (!databaseReady) {
    logger.warn('La base de datos no respondio al arranque; el servicio reintentara por peticion');
  }

  server.listen(env.PORT, '0.0.0.0', () => {
    logger.info(
      {
        port: env.PORT,
        environment: env.NODE_ENV,
        docs: `${env.PUBLIC_BASE_URL}${env.API_PREFIX}/docs`,
      },
      'API de tickets iniciada',
    );
  });

  let shuttingDown = false;

  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Cerrando el servicio...');

    await closeSocketServer();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closePool();

    logger.info('Servicio cerrado correctamente');
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'Promesa rechazada sin manejar');
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ error }, 'Excepcion no controlada');
    void shutdown('uncaughtException');
  });
}

main().catch((error) => {
  logger.fatal({ error }, 'No fue posible iniciar la API');
  process.exit(1);
});
