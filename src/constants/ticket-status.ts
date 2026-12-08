export const TICKET_STATUS = {
  ABIERTO: 'ABIERTO',
  ASIGNADO: 'ASIGNADO',
  EN_PROCESO: 'EN_PROCESO',
  RESUELTO: 'RESUELTO',
  CERRADO: 'CERRADO',
  CANCELADO: 'CANCELADO',
} as const;

export type TicketStatus = (typeof TICKET_STATUS)[keyof typeof TICKET_STATUS];

export const TICKET_STATUSES = [
  TICKET_STATUS.ABIERTO,
  TICKET_STATUS.ASIGNADO,
  TICKET_STATUS.EN_PROCESO,
  TICKET_STATUS.RESUELTO,
  TICKET_STATUS.CERRADO,
  TICKET_STATUS.CANCELADO,
] as const;

export const TICKET_PRIORITIES = ['BAJA', 'MEDIA', 'ALTA', 'CRITICA'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  ABIERTO: 'Abierto',
  ASIGNADO: 'Asignado',
  EN_PROCESO: 'En proceso',
  RESUELTO: 'Resuelto',
  CERRADO: 'Cerrado',
  CANCELADO: 'Cancelado',
};

export const STATUS_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  ABIERTO: ['ASIGNADO', 'EN_PROCESO', 'CANCELADO'],
  ASIGNADO: ['EN_PROCESO', 'ABIERTO', 'CANCELADO'],
  EN_PROCESO: ['RESUELTO', 'CANCELADO'],
  RESUELTO: ['CERRADO', 'EN_PROCESO'],
  CERRADO: [],
  CANCELADO: [],
};

export const ACTIVE_STATUSES: TicketStatus[] = ['ABIERTO', 'ASIGNADO', 'EN_PROCESO'];

export const FINAL_STATUSES: TicketStatus[] = ['CERRADO', 'CANCELADO'];

export function canTransition(from: TicketStatus, to: TicketStatus): boolean {
  return STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isFinalStatus(status: TicketStatus): boolean {
  return FINAL_STATUSES.includes(status);
}
