import { query, queryOne, txQuery, txQueryOne, withTransaction } from '../../config/database';
import { env } from '../../config/environment';
import { ROLES } from '../../constants/roles.constant';
import {
  canTransition,
  isFinalStatus,
  type TicketPriority,
  type TicketStatus,
} from '../../constants/ticket-status';
import { removeUploadedFile, toPublicUploadPath } from '../../middlewares/upload.middleware';
import { ApiError } from '../../shared/errors';
import { logger } from '../../shared/logger';
import { getPagination, paginated, type PaginatedResult } from '../../shared/pagination';
import { emitNotificationCreated } from '../../sockets/notification.events';
import { emitTicketAssigned, emitTicketCreated, emitTicketUpdated } from '../../sockets/ticket.events';
import type { AuthUser } from '../../types/express';
import {
  notifyNewTicket,
  notifyStatusChanged,
  notifyTicketAssigned,
  type NotificationRow,
} from '../notifications/notifications.service';
import { sendTicketPushNotifications } from '../push/push.service';
import { getKardex, recordKardex, type KardexEntry } from './kardex.service';
import { AUDIT_ACTIONS, AUDIT_ENTITIES } from '../auditoria/auditoria.constants';
import { recordAudit } from '../auditoria/auditoria.service';
import type {
  AddNoteDto,
  AssignTicketDto,
  ChangeStatusDto,
  ConformityDto,
  CreateTicketDto,
  ListTicketsQuery,
  PauseTicketDto,
  ResumeTicketDto,
} from './tickets.dto';

export interface TicketRow {
  id_ticket: number;
  codigo_ticket: string | null;
  asunto: string;
  descripcion_problema: string;
  como_ocurrio: string | null;
  prioridad: TicketPriority;
  estado: TicketStatus;
  fecha_creacion: string;
  fecha_asignacion: string | null;
  fecha_resolucion: string | null;
  fecha_cierre: string | null;
  fecha_actualizacion: string;
  fecha_inicio_atencion: string | null;
  minutos_pausa: number;
  esta_en_pausa: boolean;
  fecha_pausa: string | null;
  motivo_pausa: string | null;
  minutos_trabajados: number | null;
  conformidad: 'ACEPTA' | 'RECHAZA' | null;
  fecha_conformidad: string | null;
  motivo_rechazo: string | null;
  id_solicitante: number;
  solicitante: string;
  usuario_solicitante: string;
  correo_solicitante: string | null;
  id_tecnico_asignado: number | null;
  tecnico: string | null;
  usuario_tecnico: string | null;
  id_empleado: number | null;
  empleado: string | null;
  empleado_puesto: string | null;
  area_centro_costo: string | null;
  id_empleado_equipo: number | null;
  empleado_equipo: string | null;
  area_centro_costo_equipo: string | null;
  id_equipo: number;
  codigo_activo: string;
  nombre_equipo: string;
  categoria_equipo: string;
  marca: string | null;
  modelo: string | null;
  serie: string | null;
  id_categoria: number;
  nombre_categoria: string;
  id_departamento: number;
  nombre_departamento: string;
  id_encuesta: number | null;
  soluciono_problema: boolean | null;
  nivel_satisfaccion: number | null;
  comentarios_encuesta: string | null;
  categoria_encuesta: string | null;
  ruta_foto: string | null;
  mime_foto: string | null;
  tamanio_foto: number | null;
  fecha_respuesta: string | null;
  total_adjuntos: number;
  minutos_resolucion: number | null;
}

export interface TicketAttachment {
  id_adjunto: number;
  id_ticket: number;
  nombre_archivo_original: string;
  nombre_archivo_servidor: string;
  ruta_almacenamiento: string;
  mime_type: string | null;
  tamanio_bytes: number | null;
  fecha_subida: string;
  url: string;
}

export interface TicketDetail {
  ticket: TicketRow;
  adjuntos: TicketAttachment[];
  historial: KardexEntry[];
}

const DETAIL_SELECT = 'SELECT * FROM dbo.vw_TicketsDetalle';

export function buildFileUrl(relativePath: string): string {
  const base = env.PUBLIC_BASE_URL.replace(/\/+$/, '');
  return `${base}${relativePath.startsWith('/') ? relativePath : `/${relativePath}`}`;
}

function eventPayload(ticket: TicketRow) {
  return {
    id_ticket: ticket.id_ticket,
    codigo_ticket: ticket.codigo_ticket,
    asunto: ticket.asunto,
    estado: ticket.estado,
    prioridad: ticket.prioridad,
    id_solicitante: ticket.id_solicitante,
    id_tecnico_asignado: ticket.id_tecnico_asignado,
    solicitante: ticket.solicitante,
    tecnico: ticket.tecnico,
  };
}

function emitNotifications(notificaciones: NotificationRow[]): void {
  for (const notificacion of notificaciones) {
    emitNotificationCreated(notificacion.id_usuario, notificacion);
  }
  // Push es complementario: si FCM no esta configurado es un no-op.
  void sendTicketPushNotifications(notificaciones).catch((error) => {
    logger.error({ error }, 'Fallo al enviar notificaciones push');
  });
}

async function getTicketRow(idTicket: number): Promise<TicketRow> {
  const row = await queryOne<TicketRow>(`${DETAIL_SELECT} WHERE id_ticket = @id_ticket`, {
    id_ticket: idTicket,
  });
  if (!row) throw ApiError.notFound('Ticket no encontrado');
  return row;
}

function assertCanView(user: AuthUser, ticket: TicketRow): void {
  if (user.rol === ROLES.SOLICITANTE && ticket.id_solicitante !== user.id_usuario) {
    throw ApiError.forbidden('No tiene acceso a este ticket');
  }
  if (
    user.rol === ROLES.TECNICO_IT &&
    ticket.id_tecnico_asignado !== user.id_usuario
  ) {
    throw ApiError.forbidden('No tiene acceso a este ticket');
  }
}

function assertCanAddTechnicalNote(user: AuthUser, ticket: TicketRow): void {
  if (
    user.rol !== ROLES.ADMIN_IT &&
    ticket.id_tecnico_asignado !== user.id_usuario
  ) {
    throw ApiError.forbidden('Solo el tecnico asignado puede agregar notas');
  }
}

function assertCanParticipate(user: AuthUser, ticket: TicketRow): void {
  const isOwner = ticket.id_solicitante === user.id_usuario;
  const isAssignedTechnician = ticket.id_tecnico_asignado === user.id_usuario;
  if (user.rol !== ROLES.ADMIN_IT && !isOwner && !isAssignedTechnician) {
    throw ApiError.forbidden('No tiene permisos sobre este ticket');
  }
}

export interface TechnicianPermissions {
  puede_pausar: boolean;
  puede_reanudar: boolean;
  puede_reasignar: boolean;
  puede_resolver: boolean;
}

/**
 * Permisos operativos configurados por el administrador para un tecnico.
 * Si no existe fila se aplican los valores historicos: pausar, reanudar y
 * resolver habilitados; reasignar deshabilitado (solo ADMIN_IT).
 */
export async function getTechnicianPermissions(
  idUsuario: number,
): Promise<TechnicianPermissions> {
  const row = await queryOne<TechnicianPermissions>(
    `SELECT puede_pausar, puede_reanudar, puede_reasignar, puede_resolver
       FROM dbo.UsuarioPermisos
      WHERE id_usuario = @id_usuario`,
    { id_usuario: idUsuario },
  );
  return {
    puede_pausar: row?.puede_pausar ?? true,
    puede_reanudar: row?.puede_reanudar ?? true,
    puede_reasignar: row?.puede_reasignar ?? false,
    puede_resolver: row?.puede_resolver ?? true,
  };
}

export async function getAttachments(idTicket: number): Promise<TicketAttachment[]> {
  const rows = await query<Omit<TicketAttachment, 'url'>>(
    `SELECT id_adjunto, id_ticket, nombre_archivo_original, nombre_archivo_servidor,
            ruta_almacenamiento, mime_type, tamanio_bytes, fecha_subida
       FROM dbo.TicketAdjuntos
      WHERE id_ticket = @id_ticket
      ORDER BY fecha_subida ASC, id_adjunto ASC`,
    { id_ticket: idTicket },
  );

  return rows.map((row) => ({ ...row, url: buildFileUrl(row.ruta_almacenamiento) }));
}

export async function getTicketDetail(
  user: AuthUser,
  idTicket: number,
): Promise<TicketDetail> {
  const ticket = await getTicketRow(idTicket);
  assertCanView(user, ticket);

  const [adjuntos, historial] = await Promise.all([
    getAttachments(idTicket),
    getKardex(idTicket),
  ]);

  return { ticket, adjuntos, historial };
}

export async function listTickets(
  user: AuthUser,
  queryParams: ListTicketsQuery,
): Promise<PaginatedResult<TicketRow>> {
  const pagination = getPagination(queryParams as Record<string, unknown>);
  const conditions: string[] = ['1 = 1'];
  const params: Record<string, unknown> = {
    offset: pagination.offset,
    limit: pagination.limit,
  };

  if (user.rol === ROLES.SOLICITANTE) {
    conditions.push('id_solicitante = @scope_solicitante');
    params.scope_solicitante = user.id_usuario;
  } else if (user.rol === ROLES.TECNICO_IT) {
    conditions.push('id_tecnico_asignado = @scope_tecnico');
    params.scope_tecnico = user.id_usuario;
  }

  if (queryParams.estado) {
    conditions.push('estado = @estado');
    params.estado = queryParams.estado;
  }
  if (queryParams.prioridad) {
    conditions.push('prioridad = @prioridad');
    params.prioridad = queryParams.prioridad;
  }
  if (queryParams.id_categoria) {
    conditions.push('id_categoria = @id_categoria');
    params.id_categoria = queryParams.id_categoria;
  }
  if (queryParams.id_equipo) {
    conditions.push('id_equipo = @id_equipo');
    params.id_equipo = queryParams.id_equipo;
  }
  if (queryParams.id_departamento) {
    conditions.push('id_departamento = @id_departamento');
    params.id_departamento = queryParams.id_departamento;
  }
  if (queryParams.id_tecnico) {
    conditions.push('id_tecnico_asignado = @id_tecnico');
    params.id_tecnico = queryParams.id_tecnico;
  }
  if (queryParams.search) {
    conditions.push(
      '(codigo_ticket LIKE @search OR asunto LIKE @search OR descripcion_problema LIKE @search OR solicitante LIKE @search OR nombre_equipo LIKE @search)',
    );
    params.search = `%${queryParams.search}%`;
  }
  if (queryParams.desde) {
    conditions.push('fecha_creacion >= @desde');
    params.desde = queryParams.desde;
  }
  if (queryParams.hasta) {
    conditions.push('fecha_creacion < DATEADD(DAY, 1, @hasta)');
    params.hasta = queryParams.hasta;
  }

  const where = conditions.join(' AND ');

  const countRow = await queryOne<{ total: number }>(
    `SELECT COUNT(*) AS total FROM dbo.vw_TicketsDetalle WHERE ${where}`,
    params,
  );

  const rows = await query<TicketRow>(
    `${DETAIL_SELECT}
      WHERE ${where}
      ORDER BY fecha_creacion DESC, id_ticket DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
    params,
  );

  return paginated(rows, countRow?.total ?? 0, pagination);
}

async function assertAssetAndCategory(
  idEquipo: number,
  idCategoria: number,
): Promise<{ codigo_activo: string; nombre_equipo: string }> {
  const asset = await queryOne<{ codigo_activo: string; nombre_equipo: string }>(
    `SELECT codigo_activo, nombre_equipo FROM dbo.Equipos
      WHERE id_equipo = @id_equipo AND activo = 1`,
    { id_equipo: idEquipo },
  );
  if (!asset) throw ApiError.badRequest('El equipo no existe o esta inactivo');

  const category = await queryOne<{ id_categoria: number }>(
    'SELECT id_categoria FROM dbo.CategoriasProblema WHERE id_categoria = @id_categoria AND activo = 1',
    { id_categoria: idCategoria },
  );
  if (!category) throw ApiError.badRequest('La categoria no existe o esta inactiva');

  return asset;
}

export async function createTicket(
  user: AuthUser,
  dto: CreateTicketDto,
  files: Express.Multer.File[] = [],
): Promise<TicketDetail> {
  const asset = await assertAssetAndCategory(dto.id_equipo, dto.id_categoria);

  const descripcion = dto.descripcion_problema ?? '';
  let idTicket = 0;
  let notificacionesCreadas: NotificationRow[] = [];

  try {
    idTicket = await withTransaction(async (transaction) => {
      const solicitanteEmpleado = await txQueryOne<{
        id_empleado: number;
        area_centro_costo: string;
      }>(
        transaction,
        `SELECT e.id_empleado, e.area_centro_costo
           FROM dbo.Usuarios u
           INNER JOIN dbo.Empleados e ON e.id_empleado = u.id_empleado
          WHERE u.id_usuario = @id_usuario`,
        { id_usuario: user.id_usuario },
      );

      const inserted = await txQueryOne<{ id_ticket: number }>(
        transaction,
        `INSERT INTO dbo.Tickets
           (id_solicitante, id_empleado, area_centro_costo, id_equipo, id_categoria,
            asunto, descripcion_problema, como_ocurrio, prioridad, estado)
         VALUES
           (@id_solicitante, @id_empleado, @area_centro_costo, @id_equipo, @id_categoria,
            @asunto, @descripcion_problema, @como_ocurrio, @prioridad, N'ABIERTO');
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS id_ticket;`,
        {
          id_solicitante: user.id_usuario,
          id_empleado: solicitanteEmpleado?.id_empleado ?? null,
          area_centro_costo: solicitanteEmpleado?.area_centro_costo ?? null,
          id_equipo: dto.id_equipo,
          id_categoria: dto.id_categoria,
          asunto: dto.asunto,
          descripcion_problema: descripcion,
          como_ocurrio: dto.como_ocurrio ?? null,
          prioridad: dto.prioridad ?? 'MEDIA',
        },
      );

      const id = inserted!.id_ticket;

      // El equipo queda asignado al empleado que reporta la falla junto con su
      // centro de costo, para que la trazabilidad no dependa del ticket.
      if (solicitanteEmpleado) {
        await txQuery(
          transaction,
          `UPDATE dbo.Equipos
              SET id_empleado_responsable = @id_empleado,
                  area_centro_costo_responsable = @area_centro_costo
            WHERE id_equipo = @id_equipo`,
          {
            id_empleado: solicitanteEmpleado.id_empleado,
            area_centro_costo: solicitanteEmpleado.area_centro_costo,
            id_equipo: dto.id_equipo,
          },
        );
      }

      if (files.length > 0) {
        for (const file of files) {
          await txQuery(
            transaction,
            `INSERT INTO dbo.TicketAdjuntos
               (id_ticket, nombre_archivo_original, nombre_archivo_servidor, ruta_almacenamiento, mime_type, tamanio_bytes)
             VALUES
               (@id_ticket, @nombre_archivo_original, @nombre_archivo_servidor, @ruta_almacenamiento, @mime_type, @tamanio_bytes)`,
            {
              id_ticket: id,
              nombre_archivo_original: file.originalname,
              nombre_archivo_servidor: file.filename,
              ruta_almacenamiento: toPublicUploadPath(file.path),
              mime_type: file.mimetype,
              tamanio_bytes: file.size,
            },
          );
        }
      }

      await recordKardex(transaction, {
        id_ticket: id,
        id_usuario_accion: user.id_usuario,
        estado_anterior: null,
        estado_nuevo: 'ABIERTO',
        accion: 'CREACION',
        observacion: `Ticket creado para el equipo ${asset.codigo_activo} - ${asset.nombre_equipo}`,
      });

      await recordAudit(
        {
          entidad: AUDIT_ENTITIES.TICKET,
          registroId: id,
          accion: AUDIT_ACTIONS.CREAR,
          actor: user,
          resumenDatos: {
            registro: {
              id_ticket: id,
              asunto: dto.asunto,
              descripcion_problema: descripcion,
              como_ocurrio: dto.como_ocurrio ?? null,
              prioridad: dto.prioridad ?? 'MEDIA',
              estado: 'ABIERTO',
              id_equipo: dto.id_equipo,
              equipo: `${asset.codigo_activo} - ${asset.nombre_equipo}`,
              id_categoria: dto.id_categoria,
              id_solicitante: user.id_usuario,
            },
            archivo_adjunto: files.length > 0 ? files.map((f) => f.originalname) : null,
          },
        },
        transaction,
      );

      const folio = await txQueryOne<{ codigo_ticket: string | null }>(
        transaction,
        `SELECT codigo_ticket FROM dbo.Tickets WHERE id_ticket = @id_ticket`,
        { id_ticket: id },
      );

      notificacionesCreadas = await notifyNewTicket(transaction, {
        idTicket: id,
        folio: folio?.codigo_ticket ?? `TCK-${id}`,
        asunto: dto.asunto,
        solicitante: user.nombre_completo,
        actorId: user.id_usuario,
      });

      return id;
    });
  } catch (error) {
    for (const file of files) removeUploadedFile(file.path);
    throw error;
  }

  const detail = await getTicketDetail(user, idTicket);
  emitTicketCreated(eventPayload(detail.ticket));
  emitNotifications(notificacionesCreadas);
  return detail;
}

export async function assignTicket(
  user: AuthUser,
  idTicket: number,
  dto: AssignTicketDto,
): Promise<TicketDetail> {
  const ticket = await getTicketRow(idTicket);

  if (user.rol !== ROLES.ADMIN_IT) {
    if (user.rol !== ROLES.TECNICO_IT) {
      throw ApiError.forbidden('Solo el administrador o un tecnico autorizado puede reasignar');
    }
    const permisos = await getTechnicianPermissions(user.id_usuario);
    if (!permisos.puede_reasignar) {
      throw ApiError.forbidden('No tiene permiso para reasignar tickets');
    }
  }

  if (['RESUELTO', 'CERRADO', 'CANCELADO'].includes(ticket.estado)) {
    throw ApiError.conflict('No se puede asignar un ticket en estado ' + ticket.estado);
  }

  const technician = await queryOne<{ id_usuario: number; nombre_completo: string }>(
    `SELECT u.id_usuario, u.nombre_completo
       FROM dbo.Usuarios u
       INNER JOIN dbo.Roles r ON r.id_rol = u.id_rol
       INNER JOIN dbo.Empleados e ON e.id_empleado = u.id_empleado
      WHERE u.id_usuario = @id_usuario
        AND u.activo = 1
        AND e.activo = 1
        AND e.es_personal_it = 1
        AND r.nombre_rol = N'TECNICO_IT'`,
    { id_usuario: dto.id_tecnico_asignado },
  );

  if (!technician) {
    throw ApiError.badRequest(
      'El tecnico indicado no existe, esta inactivo o no pertenece al equipo de IT',
    );
  }

  const nuevoEstado: TicketStatus = ticket.estado === 'ABIERTO' ? 'ASIGNADO' : ticket.estado;
  let notificaciones: NotificationRow[] = [];

  await withTransaction(async (transaction) => {
    await txQuery(
      transaction,
      `UPDATE dbo.Tickets
          SET id_tecnico_asignado = @id_tecnico_asignado,
              estado = @estado,
              fecha_asignacion = SYSDATETIME(),
              fecha_actualizacion = SYSDATETIME()
        WHERE id_ticket = @id_ticket`,
      {
        id_ticket: idTicket,
        id_tecnico_asignado: dto.id_tecnico_asignado,
        estado: nuevoEstado,
      },
    );

    await recordKardex(transaction, {
      id_ticket: idTicket,
      id_usuario_accion: user.id_usuario,
      estado_anterior: ticket.estado,
      estado_nuevo: nuevoEstado,
      accion: 'ASIGNACION',
      observacion:
        dto.observacion ?? `Ticket asignado al tecnico ${technician.nombre_completo}`,
    });

    await recordAudit(
      {
        entidad: AUDIT_ENTITIES.TICKET,
        registroId: idTicket,
        accion: AUDIT_ACTIONS.ASIGNAR,
        actor: user,
        resumenDatos: {
          folio: ticket.codigo_ticket,
          asunto: ticket.asunto,
          anterior: {
            id_tecnico_asignado: ticket.id_tecnico_asignado,
            tecnico: ticket.tecnico,
            estado: ticket.estado,
          },
          actualizado: {
            id_tecnico_asignado: dto.id_tecnico_asignado,
            tecnico: technician.nombre_completo,
            estado: nuevoEstado,
          },
          observacion: dto.observacion ?? null,
        },
      },
      transaction,
    );

    if (ticket.estado === 'ABIERTO' && nuevoEstado === 'ASIGNADO') {
      notificaciones = await notifyStatusChanged(transaction, {
        idTicket,
        estado: nuevoEstado,
        actorId: user.id_usuario,
      });
    }

    if (ticket.id_tecnico_asignado !== dto.id_tecnico_asignado) {
      notificaciones = [
        ...notificaciones,
        ...(await notifyTicketAssigned(transaction, {
          idTicket,
          folio: ticket.codigo_ticket,
          asunto: ticket.asunto,
          idTecnico: dto.id_tecnico_asignado,
          actorId: user.id_usuario,
        })),
      ];
    }
  });

  const detail = await getTicketDetail(user, idTicket);
  emitTicketAssigned(eventPayload(detail.ticket));
  emitTicketUpdated(eventPayload(detail.ticket));
  emitNotifications(notificaciones);
  return detail;
}

export async function changeTicketStatus(
  user: AuthUser,
  idTicket: number,
  dto: ChangeStatusDto,
): Promise<TicketDetail> {
  const ticket = await getTicketRow(idTicket);

  if (!canTransition(ticket.estado, dto.estado)) {
    throw ApiError.conflict(`No se puede pasar de ${ticket.estado} a ${dto.estado}`);
  }

  if (dto.estado === 'CERRADO') {
    throw ApiError.forbidden(
      'El cierre del ticket se realiza con la encuesta de satisfaccion del solicitante',
    );
  }

  if (user.rol === ROLES.SOLICITANTE) {
    if (ticket.id_solicitante !== user.id_usuario) {
      throw ApiError.forbidden('No tiene acceso a este ticket');
    }
    if (dto.estado !== 'CANCELADO') {
      throw ApiError.forbidden('El solicitante solo puede cancelar su ticket');
    }
    if (!['ABIERTO', 'ASIGNADO'].includes(ticket.estado)) {
      throw ApiError.conflict('El ticket ya no puede cancelarse');
    }
  }

  if (user.rol === ROLES.TECNICO_IT) {
    if (ticket.id_tecnico_asignado !== user.id_usuario) {
      throw ApiError.forbidden('Solo el tecnico asignado puede cambiar el estado del ticket');
    }
    if (!['EN_PROCESO', 'RESUELTO'].includes(dto.estado)) {
      throw ApiError.forbidden('El tecnico solo puede iniciar o resolver el ticket');
    }
    if (dto.estado === 'RESUELTO') {
      const permisos = await getTechnicianPermissions(user.id_usuario);
      if (!permisos.puede_resolver) {
        throw ApiError.forbidden('No tiene permiso para resolver tickets');
      }
    }
  }

  let notificaciones: NotificationRow[] = [];

  await withTransaction(async (transaction) => {
    await txQuery(
      transaction,
      `UPDATE dbo.Tickets
          SET estado = @estado,
              fecha_inicio_atencion = CASE
                WHEN @estado = N'EN_PROCESO' AND fecha_inicio_atencion IS NULL
                THEN SYSDATETIME()
                ELSE fecha_inicio_atencion
              END,
              fecha_resolucion = CASE WHEN @estado = N'RESUELTO' THEN SYSDATETIME() ELSE fecha_resolucion END,
              fecha_cierre = CASE WHEN @estado = N'CANCELADO' THEN SYSDATETIME() ELSE fecha_cierre END,
              minutos_pausa = CASE
                WHEN @estado = N'RESUELTO' AND esta_en_pausa = 1 AND fecha_pausa IS NOT NULL
                THEN minutos_pausa + DATEDIFF(MINUTE, fecha_pausa, SYSDATETIME())
                ELSE minutos_pausa
              END,
              esta_en_pausa = CASE WHEN @estado = N'RESUELTO' THEN 0 ELSE esta_en_pausa END,
              fecha_pausa = CASE WHEN @estado = N'RESUELTO' THEN NULL ELSE fecha_pausa END,
              motivo_pausa = CASE WHEN @estado = N'RESUELTO' THEN NULL ELSE motivo_pausa END,
              fecha_actualizacion = SYSDATETIME()
        WHERE id_ticket = @id_ticket`,
      { id_ticket: idTicket, estado: dto.estado },
    );

    if (dto.estado === 'RESUELTO') {
      await txQuery(
        transaction,
        `UPDATE dbo.Tickets
            SET minutos_trabajados = CASE
                  WHEN fecha_inicio_atencion IS NOT NULL
                  THEN CASE
                    WHEN DATEDIFF(MINUTE, fecha_inicio_atencion, fecha_resolucion) - minutos_pausa < 0 THEN 0
                    ELSE DATEDIFF(MINUTE, fecha_inicio_atencion, fecha_resolucion) - minutos_pausa
                  END
                  ELSE minutos_trabajados
                END
          WHERE id_ticket = @id_ticket`,
        { id_ticket: idTicket },
      );
    }

    await recordKardex(transaction, {
      id_ticket: idTicket,
      id_usuario_accion: user.id_usuario,
      estado_anterior: ticket.estado,
      estado_nuevo: dto.estado,
      accion: 'CAMBIO_ESTADO',
      observacion: dto.observacion ?? `Estado actualizado de ${ticket.estado} a ${dto.estado}`,
    });

    await recordAudit(
      {
        entidad: AUDIT_ENTITIES.TICKET,
        registroId: idTicket,
        accion: AUDIT_ACTIONS.CAMBIAR_ESTADO,
        actor: user,
        resumenDatos: {
          folio: ticket.codigo_ticket,
          asunto: ticket.asunto,
          estado_anterior: ticket.estado,
          estado_nuevo: dto.estado,
          prioridad: ticket.prioridad,
          observacion: dto.observacion ?? null,
        },
      },
      transaction,
    );

    notificaciones = await notifyStatusChanged(transaction, {
      idTicket,
      estado: dto.estado,
      actorId: user.id_usuario,
    });
  });

  const detail = await getTicketDetail(user, idTicket);
  emitTicketUpdated(eventPayload(detail.ticket));
  emitNotifications(notificaciones);
  return detail;
}

async function assertCanOperateTechnician(
  user: AuthUser,
  ticket: TicketRow,
  permission: keyof TechnicianPermissions,
): Promise<void> {
  if (user.rol === ROLES.ADMIN_IT) return;
  if (user.rol !== ROLES.TECNICO_IT || ticket.id_tecnico_asignado !== user.id_usuario) {
    throw ApiError.forbidden('Solo el tecnico asignado puede realizar esta accion');
  }
  const permisos = await getTechnicianPermissions(user.id_usuario);
  if (!permisos[permission]) {
    throw ApiError.forbidden('No tiene permiso para realizar esta accion');
  }
}

/** Pausa el trabajo en curso guardando el motivo y el instante exacto. */
export async function pauseTicket(
  user: AuthUser,
  idTicket: number,
  dto: PauseTicketDto,
): Promise<TicketDetail> {
  const ticket = await getTicketRow(idTicket);
  await assertCanOperateTechnician(user, ticket, 'puede_pausar');

  if (ticket.estado !== 'EN_PROCESO') {
    throw ApiError.conflict('Solo se puede pausar un ticket en proceso');
  }
  if (ticket.esta_en_pausa) {
    throw ApiError.conflict('El ticket ya se encuentra en pausa');
  }

  await withTransaction(async (transaction) => {
    await txQuery(
      transaction,
      `UPDATE dbo.Tickets
          SET esta_en_pausa = 1,
              fecha_pausa = SYSDATETIME(),
              motivo_pausa = @motivo,
              fecha_actualizacion = SYSDATETIME()
        WHERE id_ticket = @id_ticket`,
      { id_ticket: idTicket, motivo: dto.motivo },
    );

    await recordKardex(transaction, {
      id_ticket: idTicket,
      id_usuario_accion: user.id_usuario,
      estado_anterior: ticket.estado,
      estado_nuevo: ticket.estado,
      accion: 'PAUSA',
      observacion: `Trabajo pausado: ${dto.motivo}`,
    });

    await recordAudit(
      {
        entidad: AUDIT_ENTITIES.TICKET,
        registroId: idTicket,
        accion: AUDIT_ACTIONS.PAUSAR,
        actor: user,
        resumenDatos: {
          folio: ticket.codigo_ticket,
          asunto: ticket.asunto,
          motivo: dto.motivo,
          estado: ticket.estado,
        },
      },
      transaction,
    );
  });

  const detail = await getTicketDetail(user, idTicket);
  emitTicketUpdated({ ...eventPayload(detail.ticket), mensaje: 'Trabajo pausado' });
  return detail;
}

/** Reanuda el trabajo acumulando los minutos que estuvo en pausa. */
export async function resumeTicket(
  user: AuthUser,
  idTicket: number,
  dto: ResumeTicketDto,
): Promise<TicketDetail> {
  const ticket = await getTicketRow(idTicket);
  await assertCanOperateTechnician(user, ticket, 'puede_reanudar');

  if (ticket.estado !== 'EN_PROCESO') {
    throw ApiError.conflict('Solo se puede reanudar un ticket en proceso');
  }
  if (!ticket.esta_en_pausa) {
    throw ApiError.conflict('El ticket no esta en pausa');
  }

  await withTransaction(async (transaction) => {
    await txQuery(
      transaction,
      `UPDATE dbo.Tickets
          SET minutos_pausa = minutos_pausa + CASE
                WHEN fecha_pausa IS NOT NULL
                THEN CASE
                  WHEN DATEDIFF(MINUTE, fecha_pausa, SYSDATETIME()) < 0 THEN 0
                  ELSE DATEDIFF(MINUTE, fecha_pausa, SYSDATETIME())
                END
                ELSE 0
              END,
              esta_en_pausa = 0,
              fecha_pausa = NULL,
              motivo_pausa = NULL,
              fecha_actualizacion = SYSDATETIME()
        WHERE id_ticket = @id_ticket`,
      { id_ticket: idTicket },
    );

    await recordKardex(transaction, {
      id_ticket: idTicket,
      id_usuario_accion: user.id_usuario,
      estado_anterior: ticket.estado,
      estado_nuevo: ticket.estado,
      accion: 'REANUDACION',
      observacion: dto.observacion ?? 'Trabajo reanudado',
    });

    await recordAudit(
      {
        entidad: AUDIT_ENTITIES.TICKET,
        registroId: idTicket,
        accion: AUDIT_ACTIONS.REANUDAR,
        actor: user,
        resumenDatos: {
          folio: ticket.codigo_ticket,
          asunto: ticket.asunto,
          observacion: dto.observacion ?? null,
          estado: ticket.estado,
        },
      },
      transaction,
    );
  });

  const detail = await getTicketDetail(user, idTicket);
  emitTicketUpdated({ ...eventPayload(detail.ticket), mensaje: 'Trabajo reanudado' });
  return detail;
}

/**
 * Constancia de conformidad del solicitante sobre un ticket RESUELTO.
 * - ACEPTA: deja fecha/hora y cierra el ticket.
 * - RECHAZA: reabre el ticket a EN_PROCESO indicando el motivo.
 */
export async function registerConformity(
  user: AuthUser,
  idTicket: number,
  dto: ConformityDto,
): Promise<TicketDetail> {
  const ticket = await getTicketRow(idTicket);

  if (user.rol !== ROLES.SOLICITANTE || ticket.id_solicitante !== user.id_usuario) {
    throw ApiError.forbidden('Solo el solicitante del ticket puede registrar la conformidad');
  }
  if (ticket.estado !== 'RESUELTO') {
    throw ApiError.conflict('La conformidad solo aplica cuando el ticket esta RESUELTO');
  }

  const acepta = dto.conformidad === 'ACEPTA';
  const nuevoEstado: TicketStatus = acepta ? 'CERRADO' : 'EN_PROCESO';

  await withTransaction(async (transaction) => {
    if (acepta) {
      await txQuery(
        transaction,
        `UPDATE dbo.Tickets
            SET estado = N'CERRADO',
                conformidad = N'ACEPTA',
                fecha_conformidad = SYSDATETIME(),
                fecha_cierre = SYSDATETIME(),
                fecha_actualizacion = SYSDATETIME()
          WHERE id_ticket = @id_ticket`,
        { id_ticket: idTicket },
      );
    } else {
      await txQuery(
        transaction,
        `UPDATE dbo.Tickets
            SET estado = N'EN_PROCESO',
                conformidad = N'RECHAZA',
                fecha_conformidad = SYSDATETIME(),
                motivo_rechazo = @motivo,
                fecha_resolucion = NULL,
                minutos_trabajados = NULL,
                fecha_actualizacion = SYSDATETIME()
          WHERE id_ticket = @id_ticket`,
        { id_ticket: idTicket, motivo: dto.motivo ?? null },
      );
    }

    await recordKardex(transaction, {
      id_ticket: idTicket,
      id_usuario_accion: user.id_usuario,
      estado_anterior: ticket.estado,
      estado_nuevo: nuevoEstado,
      accion: acepta ? 'CONFORMIDAD' : 'RECHAZO',
      observacion: acepta
        ? 'El solicitante confirmo que el problema fue solucionado'
        : `El solicitante reporto que el problema persiste: ${dto.motivo ?? 'sin detalle'}`,
    });

    await recordAudit(
      {
        entidad: AUDIT_ENTITIES.TICKET,
        registroId: idTicket,
        accion: acepta ? AUDIT_ACTIONS.CERRAR_TICKET : AUDIT_ACTIONS.RECHAZAR_SOLUCION,
        actor: user,
        resumenDatos: {
          folio: ticket.codigo_ticket,
          asunto: ticket.asunto,
          conformidad: dto.conformidad,
          motivo: dto.motivo ?? null,
          estado_anterior: ticket.estado,
          estado_nuevo: nuevoEstado,
        },
      },
      transaction,
    );
  });

  const detail = await getTicketDetail(user, idTicket);
  emitTicketUpdated({
    ...eventPayload(detail.ticket),
    mensaje: acepta ? 'Ticket cerrado por conformidad' : 'Ticket reabierto por el solicitante',
  });
  return detail;
}

export async function addNote(
  user: AuthUser,
  idTicket: number,
  dto: AddNoteDto,
): Promise<TicketDetail> {
  const ticket = await getTicketRow(idTicket);
  assertCanAddTechnicalNote(user, ticket);

  await withTransaction(async (transaction) => {
    await recordKardex(transaction, {
      id_ticket: idTicket,
      id_usuario_accion: user.id_usuario,
      estado_anterior: ticket.estado,
      estado_nuevo: ticket.estado,
      accion: 'NOTA',
      observacion: dto.observacion,
    });

    await recordAudit(
      {
        entidad: AUDIT_ENTITIES.TICKET,
        registroId: idTicket,
        accion: AUDIT_ACTIONS.AGREGAR_NOTA,
        actor: user,
        resumenDatos: {
          folio: ticket.codigo_ticket,
          asunto: ticket.asunto,
          observacion: dto.observacion,
        },
      },
      transaction,
    );
  });

  const detail = await getTicketDetail(user, idTicket);
  emitTicketUpdated({ ...eventPayload(detail.ticket), mensaje: 'Nueva nota en el ticket' });
  return detail;
}

export async function addAttachment(
  user: AuthUser,
  idTicket: number,
  file?: Express.Multer.File,
): Promise<TicketDetail> {
  if (!file) throw ApiError.badRequest('Debe adjuntar una imagen');

  const ticket = await getTicketRow(idTicket);
  assertCanParticipate(user, ticket);

  if (isFinalStatus(ticket.estado)) {
    removeUploadedFile(file.path);
    throw ApiError.conflict('No se pueden adjuntar archivos a un ticket cerrado o cancelado');
  }

  try {
    await withTransaction(async (transaction) => {
      await txQuery(
        transaction,
        `INSERT INTO dbo.TicketAdjuntos
           (id_ticket, nombre_archivo_original, nombre_archivo_servidor, ruta_almacenamiento, mime_type, tamanio_bytes)
         VALUES
           (@id_ticket, @nombre_archivo_original, @nombre_archivo_servidor, @ruta_almacenamiento, @mime_type, @tamanio_bytes)`,
        {
          id_ticket: idTicket,
          nombre_archivo_original: file.originalname,
          nombre_archivo_servidor: file.filename,
          ruta_almacenamiento: toPublicUploadPath(file.path),
          mime_type: file.mimetype,
          tamanio_bytes: file.size,
        },
      );

      await recordKardex(transaction, {
        id_ticket: idTicket,
        id_usuario_accion: user.id_usuario,
        estado_anterior: ticket.estado,
        estado_nuevo: ticket.estado,
        accion: 'ADJUNTO',
        observacion: `Se adjunto la imagen ${file.originalname}`,
      });

      await recordAudit(
        {
          entidad: AUDIT_ENTITIES.TICKET,
          registroId: idTicket,
          accion: AUDIT_ACTIONS.AGREGAR_ADJUNTO,
          actor: user,
          resumenDatos: {
            folio: ticket.codigo_ticket,
            asunto: ticket.asunto,
            nombre_archivo: file.originalname,
            tamanio_bytes: file.size,
          },
        },
        transaction,
      );
    });
  } catch (error) {
    removeUploadedFile(file.path);
    throw error;
  }

  const detail = await getTicketDetail(user, idTicket);
  emitTicketUpdated({ ...eventPayload(detail.ticket), mensaje: 'Nueva evidencia adjunta' });
  return detail;
}

/**
 * Baja logica de un ticket. No se ejecuta DELETE fisico: el trigger
 * TR_Tickets_NoEliminar protege el kardex y las encuestas vinculadas.
 * El snapshot completo se escribe en la auditoria antes de cambiar el estado.
 */
export async function deleteTicket(
  user: AuthUser,
  idTicket: number,
  observacion?: string,
): Promise<void> {
  const ticket = await getTicketRow(idTicket);

  if (!canTransition(ticket.estado, 'CANCELADO')) {
    throw ApiError.conflict(`No se puede dar de baja un ticket en estado ${ticket.estado}`);
  }

  if (user.rol === ROLES.SOLICITANTE && ticket.id_solicitante !== user.id_usuario) {
    throw ApiError.forbidden('No tiene acceso a este ticket');
  }
  if (
    user.rol === ROLES.TECNICO_IT &&
    (ticket.id_tecnico_asignado !== user.id_usuario || ticket.estado !== 'EN_PROCESO')
  ) {
    throw ApiError.forbidden('Solo el tecnico asignado puede dar de baja el ticket en atencion');
  }

  let notificaciones: NotificationRow[] = [];

  await withTransaction(async (transaction) => {
    await recordAudit(
      {
        entidad: AUDIT_ENTITIES.TICKET,
        registroId: idTicket,
        accion: AUDIT_ACTIONS.ELIMINAR,
        actor: user,
        resumenDatos: {
          registro: ticket,
          motivo: observacion ?? 'Baja logica del ticket',
        },
      },
      transaction,
    );

    await recordKardex(transaction, {
      id_ticket: idTicket,
      id_usuario_accion: user.id_usuario,
      estado_anterior: ticket.estado,
      estado_nuevo: 'CANCELADO',
      accion: 'ELIMINACION',
      observacion: observacion ?? 'Ticket dado de baja',
    });

    await txQuery(
      transaction,
      `UPDATE dbo.Tickets
          SET estado = N'CANCELADO',
              fecha_cierre = SYSDATETIME(),
              fecha_actualizacion = SYSDATETIME()
        WHERE id_ticket = @id_ticket`,
      { id_ticket: idTicket },
    );

    notificaciones = await notifyStatusChanged(transaction, {
      idTicket,
      estado: 'CANCELADO',
      actorId: user.id_usuario,
    });
  });

  const detail = await getTicketDetail(user, idTicket);
  emitTicketUpdated({ ...eventPayload(detail.ticket), mensaje: 'Ticket dado de baja' });
  emitNotifications(notificaciones);
}

export interface TicketSummary {
  total: number;
  abiertos: number;
  asignados: number;
  en_proceso: number;
  resueltos: number;
  cerrados: number;
  cancelados: number;
  pendientes_encuesta: number;
}

export async function getUserSummary(user: AuthUser): Promise<TicketSummary> {
  const params: Record<string, unknown> = {};
  let scope = '1 = 1';

  if (user.rol === ROLES.SOLICITANTE) {
    scope = 'id_solicitante = @scope_solicitante';
    params.scope_solicitante = user.id_usuario;
  } else if (user.rol === ROLES.TECNICO_IT) {
    scope = 'id_tecnico_asignado = @scope_tecnico';
    params.scope_tecnico = user.id_usuario;
  }

  const row = await queryOne<Record<keyof TicketSummary, number | null>>(
    `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN estado = N'ABIERTO'    THEN 1 ELSE 0 END) AS abiertos,
        SUM(CASE WHEN estado = N'ASIGNADO'   THEN 1 ELSE 0 END) AS asignados,
        SUM(CASE WHEN estado = N'EN_PROCESO' THEN 1 ELSE 0 END) AS en_proceso,
        SUM(CASE WHEN estado = N'RESUELTO'   THEN 1 ELSE 0 END) AS resueltos,
        SUM(CASE WHEN estado = N'CERRADO'    THEN 1 ELSE 0 END) AS cerrados,
        SUM(CASE WHEN estado = N'CANCELADO'  THEN 1 ELSE 0 END) AS cancelados,
        SUM(CASE WHEN estado = N'RESUELTO' AND id_encuesta IS NULL THEN 1 ELSE 0 END) AS pendientes_encuesta
       FROM dbo.vw_TicketsDetalle
      WHERE ${scope}`,
    params,
  );

  return {
    total: row?.total ?? 0,
    abiertos: row?.abiertos ?? 0,
    asignados: row?.asignados ?? 0,
    en_proceso: row?.en_proceso ?? 0,
    resueltos: row?.resueltos ?? 0,
    cerrados: row?.cerrados ?? 0,
    cancelados: row?.cancelados ?? 0,
    pendientes_encuesta: row?.pendientes_encuesta ?? 0,
  };
}

export interface SystemActivityTicket {
  id_ticket: number;
  codigo_ticket: string | null;
  asunto: string;
  estado: TicketStatus;
  nombre_departamento: string;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

export interface SystemActivity {
  servidor: string;
  ultima_actualizacion: string | null;
  ultimo_ticket: SystemActivityTicket | null;
  administracion: {
    ultima_actualizacion: string | null;
    ultimo_ticket: SystemActivityTicket | null;
    total: number;
  };
}

const ACTIVITY_SELECT = `
  SELECT TOP 1 id_ticket, codigo_ticket, asunto, estado, nombre_departamento,
         fecha_creacion, fecha_actualizacion
    FROM dbo.vw_TicketsDetalle
`;

/** Fecha de ultima actualizacion del sistema y del departamento Administracion. */
export async function getSystemActivity(): Promise<SystemActivity> {
  const [server, general, administracion, totalAdministracion] = await Promise.all([
    queryOne<{ servidor: string }>(`SELECT SYSDATETIME() AS servidor`),
    queryOne<SystemActivityTicket>(
      `${ACTIVITY_SELECT} ORDER BY fecha_actualizacion DESC, id_ticket DESC`,
    ),
    queryOne<SystemActivityTicket>(
      `${ACTIVITY_SELECT}
        WHERE id_departamento = (SELECT TOP 1 id_departamento FROM dbo.Departamentos WHERE es_administracion = 1)
       ORDER BY fecha_actualizacion DESC, id_ticket DESC`,
    ),
    queryOne<{ total: number }>(
      `SELECT COUNT(*) AS total FROM dbo.vw_TicketsDetalle
        WHERE id_departamento = (SELECT TOP 1 id_departamento FROM dbo.Departamentos WHERE es_administracion = 1)`,
    ),
  ]);

  return {
    servidor: server?.servidor ?? new Date().toISOString(),
    ultima_actualizacion: general?.fecha_actualizacion ?? null,
    ultimo_ticket: general,
    administracion: {
      ultima_actualizacion: administracion?.fecha_actualizacion ?? null,
      ultimo_ticket: administracion,
      total: totalAdministracion?.total ?? 0,
    },
  };
}
