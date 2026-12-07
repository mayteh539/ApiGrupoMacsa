import type { NotificationRow } from '../modules/notifications/notifications.service';
import { getIO } from './socket.server';

/** Envía la notificación persistida al usuario destinatario en tiempo real. */
export function emitNotificationCreated(
  idUsuario: number,
  notification: NotificationRow,
): void {
  const io = getIO();
  if (!io) return;

  io.to(`user:${idUsuario}`).emit('notificacion:nueva', {
    id_notificacion: notification.id_notificacion,
    id_usuario: notification.id_usuario,
    id_ticket: notification.id_ticket,
    codigo_ticket: notification.codigo_ticket,
    tipo: notification.tipo,
    titulo: notification.titulo,
    mensaje: notification.mensaje,
    leida: notification.leida,
    fecha_creacion: notification.fecha_creacion,
  });
}
