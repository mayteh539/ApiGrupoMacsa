import { sql, query, queryOne, txQuery, txQueryOne } from '../../config/database';
import { ROLES } from '../../constants/roles.constant';
import { TICKET_STATUS_LABELS, type TicketStatus } from '../../constants/ticket-status';
import { ApiError } from '../../shared/errors';

export type NotificationType = 'TICKET_CREADO' | 'ESTADO_ACTUALIZADO';

export interface NotificationRow {
  id_notificacion: number;
  id_usuario: number;
  id_ticket: number | null;
  codigo_ticket: string | null;
  tipo: NotificationType;
  titulo: string;
  mensaje: string;
  leida: boolean;
  fecha_creacion: string;
  fecha_lectura: string | null;
}

export interface NotificationList {
  data: NotificationRow[];
  no_leidas: number;
  total: number;
}

const NOTIFICATION_SELECT = `
  SELECT n.id_notificacion, n.id_usuario, n.id_ticket, t.codigo_ticket,
         n.tipo, n.titulo, n.mensaje, n.leida, n.fecha_creacion, n.fecha_lectura
    FROM dbo.Notificaciones n
    LEFT JOIN dbo.Tickets t ON t.id_ticket = n.id_ticket
`;

export async function listNotifications(
  idUsuario: number,
  limit = 30,
): Promise<NotificationList> {
  const params = { id_usuario: idUsuario, limit };
  const [rows, counts] = await Promise.all([
    query<NotificationRow>(
      `${NOTIFICATION_SELECT}
        WHERE n.id_usuario = @id_usuario
        ORDER BY n.leida ASC, n.fecha_creacion DESC, n.id_notificacion DESC
        OFFSET 0 ROWS FETCH NEXT @limit ROWS ONLY`,
      params,
    ),
    queryOne<{ total: number; no_leidas: number }>(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN leida = 0 THEN 1 ELSE 0 END) AS no_leidas
         FROM dbo.Notificaciones
        WHERE id_usuario = @id_usuario`,
      params,
    ),
  ]);

  return {
    data: rows,
    no_leidas: counts?.no_leidas ?? 0,
    total: counts?.total ?? 0,
  };
}

export async function markNotificationAsRead(
  idUsuario: number,
  idNotificacion: number,
): Promise<NotificationRow> {
  const existing = await queryOne<{ id_notificacion: number }>(
    `SELECT id_notificacion FROM dbo.Notificaciones
      WHERE id_notificacion = @id_notificacion AND id_usuario = @id_usuario`,
    { id_notificacion: idNotificacion, id_usuario: idUsuario },
  );
  if (!existing) throw ApiError.notFound('Notificacion no encontrada');

  await query(
    `UPDATE dbo.Notificaciones
        SET leida = 1, fecha_lectura = COALESCE(fecha_lectura, SYSDATETIME())
      WHERE id_notificacion = @id_notificacion AND id_usuario = @id_usuario`,
    { id_notificacion: idNotificacion, id_usuario: idUsuario },
  );

  const row = await queryOne<NotificationRow>(
    `${NOTIFICATION_SELECT} WHERE n.id_notificacion = @id_notificacion`,
    { id_notificacion: idNotificacion },
  );
  if (!row) throw ApiError.notFound('Notificacion no encontrada');
  return row;
}

export async function markAllNotificationsAsRead(idUsuario: number): Promise<number> {
  const params = { id_usuario: idUsuario };
  const pendientes = await queryOne<{ total: number }>(
    `SELECT COUNT(*) AS total FROM dbo.Notificaciones
      WHERE id_usuario = @id_usuario AND leida = 0`,
    params,
  );

  await query(
    `UPDATE dbo.Notificaciones
        SET leida = 1, fecha_lectura = COALESCE(fecha_lectura, SYSDATETIME())
      WHERE id_usuario = @id_usuario AND leida = 0`,
    params,
  );

  return pendientes?.total ?? 0;
}

async function insertNotification(
  transaction: sql.Transaction,
  input: {
    idUsuario: number;
    idTicket: number;
    tipo: NotificationType;
    titulo: string;
    mensaje: string;
  },
): Promise<NotificationRow> {
  const inserted = await txQueryOne<{ id_notificacion: number }>(
    transaction,
    `INSERT INTO dbo.Notificaciones (id_usuario, id_ticket, tipo, titulo, mensaje)
      VALUES (@id_usuario, @id_ticket, @tipo, @titulo, @mensaje);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS id_notificacion;`,
    {
      id_usuario: input.idUsuario,
      id_ticket: input.idTicket,
      tipo: input.tipo,
      titulo: input.titulo,
      mensaje: input.mensaje,
    },
  );

  const row = await txQueryOne<NotificationRow>(
    transaction,
    `${NOTIFICATION_SELECT} WHERE n.id_notificacion = @id_notificacion`,
    { id_notificacion: inserted!.id_notificacion },
  );
  return row!;
}

/**
 * Avisa a los administradores sobre un reporte nuevo. El ticket aun no tiene
 * tecnico asignado y la API solo permite verlo al administrador o al dueno, asi
 * que notificar a todos los tecnicos generaba enlaces que terminaban en 403.
 * Al tecnico se le avisa cuando el ticket queda asignado a el.
 */
export async function notifyNewTicket(
  transaction: sql.Transaction,
  input: {
    idTicket: number;
    folio: string;
    asunto: string;
    solicitante: string;
    actorId: number;
  },
): Promise<NotificationRow[]> {
  const destinatarios = await txQuery<{ id_usuario: number }>(
    transaction,
    `SELECT DISTINCT u.id_usuario
       FROM dbo.Usuarios u
      INNER JOIN dbo.Roles r ON r.id_rol = u.id_rol
      WHERE u.activo = 1
        AND r.nombre_rol = @rol_admin
        AND u.id_usuario <> @actor_id`,
    {
      rol_admin: ROLES.ADMIN_IT,
      actor_id: input.actorId,
    },
  );

  const titulo = `Nuevo ticket ${input.folio}`;
  const mensaje = `${input.asunto} · Reportado por ${input.solicitante}`;

  const notificaciones: NotificationRow[] = [];
  for (const destinatario of destinatarios) {
    notificaciones.push(
      await insertNotification(transaction, {
        idUsuario: destinatario.id_usuario,
        idTicket: input.idTicket,
        tipo: 'TICKET_CREADO',
        titulo,
        mensaje,
      }),
    );
  }
  return notificaciones;
}

/**
 * Avisa al tecnico en cuanto un ticket queda bajo su responsabilidad. A partir
 * de ese momento la API le permite consultar el detalle sin recibir 403.
 */
export async function notifyTicketAssigned(
  transaction: sql.Transaction,
  input: {
    idTicket: number;
    folio: string | null;
    asunto: string;
    idTecnico: number;
    actorId: number;
  },
): Promise<NotificationRow[]> {
  if (input.idTecnico === input.actorId) return [];

  const folio = input.folio ?? `TCK-${input.idTicket}`;
  return [
    await insertNotification(transaction, {
      idUsuario: input.idTecnico,
      idTicket: input.idTicket,
      tipo: 'ESTADO_ACTUALIZADO',
      titulo: `Ticket ${folio} asignado a ti`,
      mensaje: `${input.asunto} · Revisa el detalle para iniciar la atencion.`,
    }),
  ];
}

/** Avisa al solicitante cuando su reporte cambia de estado. */
export async function notifyStatusChanged(
  transaction: sql.Transaction,
  input: { idTicket: number; estado: TicketStatus; actorId: number },
): Promise<NotificationRow[]> {
  const ticket = await txQueryOne<{
    id_solicitante: number;
    codigo_ticket: string | null;
    asunto: string;
  }>(
    transaction,
    `SELECT id_solicitante, codigo_ticket, asunto
       FROM dbo.Tickets
      WHERE id_ticket = @id_ticket`,
    { id_ticket: input.idTicket },
  );
  if (!ticket || ticket.id_solicitante === input.actorId) return [];

  const folio = ticket.codigo_ticket ?? `TCK-${input.idTicket}`;
  const etiqueta = TICKET_STATUS_LABELS[input.estado] ?? input.estado;
  const titulo =
    input.estado === 'RESUELTO'
      ? `Tu ticket ${folio} ya está resuelto`
      : `Tu ticket ${folio} cambió a ${etiqueta}`;

  return [
    await insertNotification(transaction, {
      idUsuario: ticket.id_solicitante,
      idTicket: input.idTicket,
      tipo: 'ESTADO_ACTUALIZADO',
      titulo,
      mensaje: `${ticket.asunto} · Revisa el detalle para ver el progreso.`,
    }),
  ];
}
