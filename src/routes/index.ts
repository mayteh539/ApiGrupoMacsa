import { Router } from 'express';
import { healthCheck } from '../config/database';
import { asyncHandler } from '../shared/http';
import { authRouter } from '../modules/auth/auth.routes';
import { usersRouter } from '../modules/users/users.routes';
import { categoriesRouter, departmentsRouter } from '../modules/catalogs/catalogs.routes';
import { assetsRouter } from '../modules/assets/assets.routes';
import { ticketsRouter } from '../modules/tickets/tickets.routes';
import { surveyRouter } from '../modules/survey/survey.routes';
import { reportsRouter } from '../modules/reports/reports.routes';

export const apiRouter = Router();

apiRouter.get(
  '/health',
  asyncHandler(async (_req, res) => {
    const database = await healthCheck();
    res.status(database ? 200 : 503).json({
      status: database ? 'ok' : 'degraded',
      database,
      timestamp: new Date().toISOString(),
    });
  }),
);

apiRouter.use('/auth', authRouter);
apiRouter.use('/usuarios', usersRouter);
apiRouter.use('/departamentos', departmentsRouter);
apiRouter.use('/categorias', categoriesRouter);
apiRouter.use('/equipos', assetsRouter);
apiRouter.use('/tickets', ticketsRouter);
apiRouter.use('/encuestas', surveyRouter);
apiRouter.use('/reportes', reportsRouter);
