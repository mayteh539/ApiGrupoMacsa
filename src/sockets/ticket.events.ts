import { ROLES } from '../constants/roles.constant';
import { PUSH_SOUND } from '../modules/push/push-payload';
import { getIO } from './socket.server';

export interface TicketEventPayload {
  id_ticket: number;
  codigo_ticket: string | null;
  asunto: string;
  estado: string;
  prioridad: string;
  id_solicitante: number;
  id_tecnico_asignado: number | null;
  solicitante?: string | null;
  tecnico?: string | null;
  mensaje?: string;
  sound?: string;
  alert_key?: string;
}

function emit(room: string, event: string, payload: TicketEventPayload): void {
  const io = getIO();
  if (!io) return;
  io.to(room).emit(event, {
    ...payload,
    sound: PUSH_SOUND,
    alert_key: `${event}:${payload.id_ticket}`,
  });
}

export function emitTicketCreated(payload: TicketEventPayload): void {
  emit(`role:${ROLES.ADMIN_IT}`, 'ticket:creado', payload);
}

export function emitTicketAssigned(payload: TicketEventPayload): void {
  if (payload.id_tecnico_asignado) {
    emit(`user:${payload.id_tecnico_asignado}`, 'ticket:asignado', payload);
  }
  emit(`role:${ROLES.ADMIN_IT}`, 'ticket:asignado', payload);
}

export function emitTicketUpdated(payload: TicketEventPayload): void {
  emit(`user:${payload.id_solicitante}`, 'ticket:actualizado', payload);
  if (payload.id_tecnico_asignado) {
    emit(`user:${payload.id_tecnico_asignado}`, 'ticket:actualizado', payload);
  }
  emit(`role:${ROLES.ADMIN_IT}`, 'ticket:actualizado', payload);
}
