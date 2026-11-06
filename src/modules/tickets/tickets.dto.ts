import { z } from 'zod';
import { TICKET_PRIORITIES, TICKET_STATUSES } from '../../constants/ticket-status';

export const createTicketSchema = z.object({
  id_equipo: z.coerce.number().int().positive(),
  id_categoria: z.coerce.number().int().positive(),
  asunto: z.string().trim().min(5, 'El asunto debe tener al menos 5 caracteres').max(150),
  descripcion_problema: z
    .string()
    .trim()
    .min(10, 'La descripcion debe tener al menos 10 caracteres')
    .max(5000),
  como_ocurrio: z.string().trim().max(5000).optional().nullable(),
  prioridad: z.enum(TICKET_PRIORITIES).optional(),
});

export const listTicketsQuerySchema = z.object({
  estado: z.enum(TICKET_STATUSES).optional(),
  prioridad: z.enum(TICKET_PRIORITIES).optional(),
  id_categoria: z.coerce.number().int().positive().optional(),
  id_equipo: z.coerce.number().int().positive().optional(),
  id_tecnico: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(100).optional(),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

export const assignTicketSchema = z.object({
  id_tecnico_asignado: z.coerce.number().int().positive(),
  observacion: z.string().trim().max(1000).optional(),
});

export const changeStatusSchema = z.object({
  estado: z.enum(TICKET_STATUSES),
  observacion: z.string().trim().max(1000).optional(),
});

export const addNoteSchema = z.object({
  observacion: z.string().trim().min(1, 'La nota no puede estar vacia').max(2000),
});

export const ticketIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type CreateTicketDto = z.infer<typeof createTicketSchema>;
export type ListTicketsQuery = z.infer<typeof listTicketsQuerySchema>;
export type AssignTicketDto = z.infer<typeof assignTicketSchema>;
export type ChangeStatusDto = z.infer<typeof changeStatusSchema>;
export type AddNoteDto = z.infer<typeof addNoteSchema>;
