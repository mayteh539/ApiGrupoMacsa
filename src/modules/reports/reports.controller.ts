import type { Request, Response } from 'express';
import type { ReportQuery } from './reports.dto';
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
