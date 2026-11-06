import type { Request, Response } from 'express';
import type {
  AddNoteDto,
  AssignTicketDto,
  ChangeStatusDto,
  CreateTicketDto,
  ListTicketsQuery,
} from './tickets.dto';
import * as ticketsService from './tickets.service';

export async function list(req: Request, res: Response): Promise<void> {
  const result = await ticketsService.listTickets(
    req.user!,
    req.validated.query as ListTicketsQuery,
  );
  res.status(200).json(result);
}

export async function getById(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const detail = await ticketsService.getTicketDetail(req.user!, id);
  res.status(200).json(detail);
}

export async function create(req: Request, res: Response): Promise<void> {
  const detail = await ticketsService.createTicket(
    req.user!,
    req.validated.body as CreateTicketDto,
    req.file,
  );
  res.status(201).json(detail);
}

export async function assign(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const detail = await ticketsService.assignTicket(
    req.user!,
    id,
    req.validated.body as AssignTicketDto,
  );
  res.status(200).json(detail);
}

export async function changeStatus(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const detail = await ticketsService.changeTicketStatus(
    req.user!,
    id,
    req.validated.body as ChangeStatusDto,
  );
  res.status(200).json(detail);
}

export async function addNote(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const detail = await ticketsService.addNote(req.user!, id, req.validated.body as AddNoteDto);
  res.status(200).json(detail);
}

export async function addAttachment(req: Request, res: Response): Promise<void> {
  const { id } = req.validated.params as { id: number };
  const detail = await ticketsService.addAttachment(req.user!, id, req.file);
  res.status(201).json(detail);
}

export async function mySummary(req: Request, res: Response): Promise<void> {
  const result = await ticketsService.getUserSummary(req.user!);
  res.status(200).json(result);
}
