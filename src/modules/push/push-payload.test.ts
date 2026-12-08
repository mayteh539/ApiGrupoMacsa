import { describe, expect, it } from 'vitest';

import {
  ANDROID_CHANNEL_ID,
  PUSH_SOUND,
  PUSH_SOUND_FILE,
  buildAlertData,
  buildTicketPushMessage,
} from './push-payload';

const notification = {
  id_notificacion: 7,
  id_usuario: 3,
  id_ticket: 42,
  codigo_ticket: 'TKT-42',
  tipo: 'TICKET_CREADO' as const,
  titulo: 'Nuevo ticket TKT-42',
  mensaje: 'Impresora sin conexion',
};

describe('buildTicketPushMessage', () => {
  it('incluye sonido en Android, APNs y datos de la notificacion', () => {
    const message = buildTicketPushMessage(notification);

    expect(message.notification).toEqual({
      title: notification.titulo,
      body: notification.mensaje,
    });
    expect(message.android.notification).toEqual({
      channelId: ANDROID_CHANNEL_ID,
      sound: PUSH_SOUND,
      priority: 'high',
    });
    expect(message.apns.payload.aps.sound).toBe(PUSH_SOUND_FILE);
    expect(message.data.sound).toBe(PUSH_SOUND);
  });

  it('genera una clave estable para deduplicar la alerta', () => {
    const data = buildAlertData(notification);

    expect(data.event).toBe('ticket:creado');
    expect(data.alert_key).toBe('ticket:creado:42:7');
    expect(data.id_ticket).toBe('42');
  });
});
