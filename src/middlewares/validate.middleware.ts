import type { RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';
import { removeUploadedFile } from './upload.middleware';

export interface RequestSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export const validate = (schemas: RequestSchemas): RequestHandler => {
  return (req, _res, next) => {
    try {
      const body = schemas.body ? schemas.body.parse(req.body) : req.body;
      const query = schemas.query ? schemas.query.parse(req.query) : req.query;
      const params = schemas.params ? schemas.params.parse(req.params) : req.params;

      req.validated = { body, query, params };
      req.body = body;

      next();
    } catch (error) {
      removeUploadedFile(req.file?.path);
      const files = req.files;
      if (Array.isArray(files)) {
        for (const file of files) removeUploadedFile(file.path);
      }
      next(error);
    }
  };
};
