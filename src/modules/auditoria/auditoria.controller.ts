import type { Request, Response } from 'express';
import type { ListAuditQuery } from './auditoria.dto';
import * as auditoriaService from './auditoria.service';

export async function list(req: Request, res: Response): Promise<void> {
  const result = await auditoriaService.listAuditEvents(
    req.validated.query as ListAuditQuery,
  );
  res.status(200).json(result);
}
