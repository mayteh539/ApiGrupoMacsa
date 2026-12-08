import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/environment';
import { ApiError } from '../shared/errors';
import { logger } from '../shared/logger';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
    },
  });
};

const SQL_ERROR_MAP: Record<number, { status: number; code: string }> = {
  50010: { status: 409, code: 'INVALID_STATUS_TRANSITION' },
  50011: { status: 422, code: 'TECHNICIAN_REQUIRED' },
  50012: { status: 409, code: 'TICKET_NOT_DELETABLE' },
  50013: { status: 409, code: 'KARDEX_IMMUTABLE' },
  50014: { status: 422, code: 'SURVEY_NOT_ALLOWED' },
  50015: { status: 422, code: 'INVALID_TECHNICIAN_ROLE' },
  50016: { status: 409, code: 'EMPLOYEE_INACTIVE' },
  50017: { status: 422, code: 'EMPLOYEE_NOT_IT' },
  50018: { status: 409, code: 'AUDIT_IMMUTABLE' },
  2627: { status: 409, code: 'DUPLICATE_KEY' },
  2601: { status: 409, code: 'DUPLICATE_KEY' },
  547: { status: 409, code: 'FOREIGN_KEY_VIOLATION' },
};

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error instanceof ApiError) {
    res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Datos invalidos',
        details: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (error instanceof multer.MulterError) {
    const message =
      error.code === 'LIMIT_FILE_SIZE'
        ? `El archivo supera el limite de ${env.MAX_UPLOAD_MB} MB`
        : 'Error al procesar el archivo adjunto';
    res.status(400).json({ error: { code: error.code, message } });
    return;
  }

  if (error instanceof SyntaxError && 'body' in error) {
    res.status(400).json({
      error: { code: 'INVALID_JSON', message: 'El cuerpo de la peticion no es JSON valido' },
    });
    return;
  }

  const sqlError = error as { number?: number; message?: string };
  const mapped = sqlError.number ? SQL_ERROR_MAP[sqlError.number] : undefined;

  if (mapped) {
    res.status(mapped.status).json({
      error: { code: mapped.code, message: sqlError.message ?? 'Operacion rechazada por la base de datos' },
    });
    return;
  }

  logger.error(
    { error, method: req.method, path: req.originalUrl },
    'Error no controlado',
  );

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message:
        env.NODE_ENV === 'production'
          ? 'Error interno del servidor'
          : (error as Error).message,
    },
  });
};
