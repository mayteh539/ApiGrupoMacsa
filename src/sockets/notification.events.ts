import type { NotificationRow } from '../modules/notifications/notifications.service';
import { buildAlertData, PUSH_SOUND } from '../modules/push/push-payload';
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
    // La app usa estos campos para reproducir la alerta y deduplicarla si
    // llega tambien por FCM.
    sound: PUSH_SOUND,
    ...buildAlertData(notification),
  });
}
