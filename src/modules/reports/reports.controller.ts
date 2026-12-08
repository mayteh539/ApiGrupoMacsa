import type { Request, Response } from 'express';
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
} from '../auditoria/auditoria.constants';
import { recordAudit } from '../auditoria/auditoria.service';
import type { ReportExportDto, ReportQuery } from './reports.dto';
import * as reportsService from './reports.service';

export async function dashboard(_req: Request, res: Response): Promise<void> {
  const data = await reportsService.getDashboard();
  res.status(200).json({ data });
}

export async function byStatus(_req: Request, res: Response): Promise<void> {
  const data = await reportsService.getTicketsByStatus();
  res.status(200).json({ data });
}

export async function byPriority(_req: Request, res: Response): Promise<void> {
  const data = await reportsService.getTicketsByPriority();
  res.status(200).json({ data });
}

export async function byCategory(_req: Request, res: Response): Promise<void> {
  const data = await reportsService.getTicketsByCategory();
  res.status(200).json({ data });
}

export async function byDepartment(_req: Request, res: Response): Promise<void> {
  const data = await reportsService.getTicketsByDepartment();
  res.status(200).json({ data });
}

export async function topEquipment(req: Request, res: Response): Promise<void> {
  const { limit } = req.validated.query as ReportQuery;
  const data = await reportsService.getTopEquipment(limit ?? 10);
  res.status(200).json({ data });
}

export async function topRequesters(req: Request, res: Response): Promise<void> {
  const { limit } = req.validated.query as ReportQuery;
  const data = await reportsService.getTopRequesters(limit ?? 10);
  res.status(200).json({ data });
}

export async function resolutionTimes(_req: Request, res: Response): Promise<void> {
  const data = await reportsService.getResolutionTimes();
  res.status(200).json({ data });
}

export async function satisfaction(_req: Request, res: Response): Promise<void> {
  const [summary, distribution] = await Promise.all([
    reportsService.getSatisfactionSummary(),
    reportsService.getSatisfactionDistribution(),
  ]);
  res.status(200).json({ data: { ...summary, distribucion: distribution } });
}

export async function trend(req: Request, res: Response): Promise<void> {
  const { dias } = req.validated.query as ReportQuery;
  const data = await reportsService.getTrend(dias ?? 30);
  res.status(200).json({ data });
}

export async function exportCsv(_req: Request, res: Response): Promise<void> {
  const csv = await reportsService.buildReportCsv();
  const fecha = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="reporte_macsa_${fecha}.csv"`,
  );
  res.status(200).send(csv);
}

/**
 * Las exportaciones PDF/Excel se generan en el cliente para incluir filtros y
 * datos de la vista. Este endpoint deja el rastro en Auditoria con el actor,
 * el formato y cuantos registros se descargaron.
 */
export async function registerExport(
  req: Request,
  res: Response,
): Promise<void> {
  const { formato, total, filtros } = req.validated.body as ReportExportDto;
  await recordAudit({
    entidad: AUDIT_ENTITIES.REPORTE,
    registroId: 0,
    accion:
      formato === 'PDF'
        ? AUDIT_ACTIONS.EXPORTAR_REPORTES_PDF
        : AUDIT_ACTIONS.EXPORTAR_REPORTES_XLSX,
    actor: req.user!,
    resumenDatos: {
      formato,
      detalle: `Informe de tickets descargado en ${formato}`,
      registros_descargados: total ?? 0,
      filtros: filtros?.trim() || 'Sin filtros',
    },
  });
  res.status(201).json({ registrado: true });
}
