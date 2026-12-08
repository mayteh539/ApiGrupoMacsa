import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
} from 'firebase-admin/app';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';

import { env } from '../../config/environment';
import { query } from '../../config/database';
import type { NotificationRow } from '../notifications/notifications.service';
import { logger } from '../../shared/logger';
import { buildTicketPushMessage, type PushPlatform } from './push-payload';

let messagingClient: Messaging | null | undefined;

/** FCM solo se inicializa cuando hay credenciales; nunca bloquea la API. */
function getMessagingClient(): Messaging | null {
  if (messagingClient !== undefined) return messagingClient;

  if (!env.FCM_ENABLED) {
    messagingClient = null;
    return messagingClient;
  }

  try {
    if (getApps().length === 0) {
      if (
        env.FIREBASE_PROJECT_ID &&
        env.FIREBASE_CLIENT_EMAIL &&
        env.FIREBASE_PRIVATE_KEY
      ) {
        initializeApp({
          credential: cert({
            projectId: env.FIREBASE_PROJECT_ID,
            clientEmail: env.FIREBASE_CLIENT_EMAIL,
            privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
          }),
        });
      } else if (env.GOOGLE_APPLICATION_CREDENTIALS) {
        initializeApp({ credential: applicationDefault() });
      } else {
        logger.warn(
          'FCM_ENABLED=true pero no hay credenciales de Firebase; se omite el envio push',
        );
        messagingClient = null;
        return messagingClient;
      }
    }
    messagingClient = getMessaging();
  } catch (error) {
    logger.error({ error }, 'No fue posible inicializar Firebase Admin');
    messagingClient = null;
  }
  return messagingClient;
}

export function isPushConfigured(): boolean {
  return getMessagingClient() !== null;
}

export async function registerPushToken(
  idUsuario: number,
  token: string,
  plataforma: PushPlatform,
): Promise<void> {
  await query(
    `IF EXISTS (SELECT 1 FROM dbo.DispositivosToken WHERE token = @token)
       UPDATE dbo.DispositivosToken
          SET id_usuario = @id_usuario,
              plataforma = @plataforma,
              activo = 1,
              fecha_registro = SYSDATETIME()
        WHERE token = @token
     ELSE
       INSERT INTO dbo.DispositivosToken (id_usuario, token, plataforma)
       VALUES (@id_usuario, @token, @plataforma);`,
    { id_usuario: idUsuario, token, plataforma },
  );
}

export async function unregisterPushToken(
  idUsuario: number,
  token: string,
): Promise<void> {
  await query(
    `DELETE FROM dbo.DispositivosToken
      WHERE id_usuario = @id_usuario AND token = @token`,
    { id_usuario: idUsuario, token },
  );
}

async function getActiveTokens(idUsuario: number): Promise<string[]> {
  const rows = await query<{ token: string }>(
    `SELECT token
       FROM dbo.DispositivosToken
      WHERE id_usuario = @id_usuario AND activo = 1`,
    { id_usuario: idUsuario },
  );
  return rows.map((row) => row.token);
}

/** Envia la misma alerta sonora a todos los dispositivos activos del usuario. */
export async function sendTicketPushNotifications(
  notificaciones: NotificationRow[],
): Promise<void> {
  const messaging = getMessagingClient();
  if (!messaging || notificaciones.length === 0) return;

  for (const notificacion of notificaciones) {
    try {
      const tokens = await getActiveTokens(notificacion.id_usuario);
      if (tokens.length === 0) continue;

      const message = buildTicketPushMessage(notificacion);
      const resultados = await Promise.allSettled(
        tokens.map((token) => messaging.send({ ...message, token })),
      );
      const fallidos = resultados.filter(
        (resultado) => resultado.status === 'rejected',
      ).length;
      if (fallidos > 0) {
        logger.warn(
          { id_usuario: notificacion.id_usuario, fallidos },
          'Algunos dispositivos no recibieron la notificacion push',
        );
      }
    } catch (error) {
      logger.error(
        { error, id_notificacion: notificacion.id_notificacion },
        'No fue posible enviar la notificacion push',
      );
    }
  }
}
