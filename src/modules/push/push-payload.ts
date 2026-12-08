import type { NotificationRow } from '../notifications/notifications.service';

/** Debe coincidir con el recurso nativo y con el canal creado en Flutter. */
export const PUSH_SOUND = 'ticket_alert';
export const PUSH_SOUND_FILE = 'ticket_alert.wav';
export const ANDROID_CHANNEL_ID = 'ticket_alerts';

export type PushPlatform = 'android' | 'ios';

export interface TicketPushMessage {
  notification: { title: string; body: string };
  android: {
    notification: {
      channelId: string;
      sound: string;
      priority: 'high';
    };
  };
  apns: {
    payload: {
      aps: {
        sound: string;
        badge: number;
        'content-available': number;
      };
    };
  };
  data: Record<string, string>;
}

type TicketNotificationLike = Pick<
  NotificationRow,
  | 'id_notificacion'
  | 'id_usuario'
  | 'id_ticket'
  | 'codigo_ticket'
  | 'tipo'
  | 'titulo'
  | 'mensaje'
>;

function eventFor(tipo: string): string {
  return tipo === 'TICKET_CREADO' ? 'ticket:creado' : 'ticket:actualizado';
}

/** Datos comunes para Socket.io y FCM; permiten deduplicar la alerta en la app. */
export function buildAlertData(
  notification: TicketNotificationLike,
): Record<string, string> {
  const event = eventFor(notification.tipo);
  return {
    event,
    id_notificacion: String(notification.id_notificacion),
    id_usuario: String(notification.id_usuario),
    id_ticket: String(notification.id_ticket ?? ''),
    codigo_ticket: notification.codigo_ticket ?? '',
    tipo: notification.tipo,
    titulo: notification.titulo,
    mensaje: notification.mensaje,
    sound: PUSH_SOUND,
    alert_key: `${event}:${notification.id_ticket ?? notification.codigo_ticket ?? ''}:${notification.id_notificacion}`,
  };
}

/**
 * Payload FCM con sonido en todas las secciones nativas.
 *
 * FCM HTTP v1 no admite `sound` dentro de `notification`; el valor se envia en
 * `data.sound` y, de forma efectiva, en `android.notification.sound` y
 * `apns.payload.aps.sound`.
 */
export function buildTicketPushMessage(
  notification: TicketNotificationLike,
): TicketPushMessage {
  return {
    notification: {
      title: notification.titulo,
      body: notification.mensaje,
    },
    android: {
      notification: {
        channelId: ANDROID_CHANNEL_ID,
        sound: PUSH_SOUND,
        priority: 'high',
      },
    },
    apns: {
      payload: {
        aps: {
          sound: PUSH_SOUND_FILE,
          badge: 1,
          'content-available': 1,
        },
      },
    },
    data: buildAlertData(notification),
  };
}
