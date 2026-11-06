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
import { getPagination, paginated, type PaginatedResult } from '../../shared/pagination';
import { emitTicketAssigned, emitTicketCreated, emitTicketUpdated } from '../../sockets/ticket.events';
import type { AuthUser } from '../../types/express';
import { getKardex, recordKardex, type KardexEntry } from './kardex.service';
import type {
  AddNoteDto,
  AssignTicketDto,
  ChangeStatusDto,
  CreateTicketDto,
  ListTicketsQuery,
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
  id_solicitante: number;
  solicitante: string;
  usuario_solicitante: string;
  correo_solicitante: string | null;
  id_tecnico_asignado: number | null;
  tecnico: string | null;
  usuario_tecnico: string | null;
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

function buildFileUrl(relativePath: string): string {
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
}

function assertCanParticipate(user: AuthUser, ticket: TicketRow): void {
  const isOwner = ticket.id_solicitante === user.id_usuario;
  const isAssignedTechnician = ticket.id_tecnico_asignado === user.id_usuario;
  if (user.rol !== ROLES.ADMIN_IT && !isOwner && !isAssignedTechnician) {
    throw ApiError.forbidden('No tiene permisos sobre este ticket');
  }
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
    conditions.push(
      '(id_tecnico_asignado = @scope_tecnico OR (id_tecnico_asignado IS NULL AND estado = N\'ABIERTO\'))',
    );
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
  file?: Express.Multer.File,
): Promise<TicketDetail> {
  const asset = await assertAssetAndCategory(dto.id_equipo, dto.id_categoria);

  let idTicket = 0;

  try {
    idTicket = await withTransaction(async (transaction) => {
      const inserted = await txQueryOne<{ id_ticket: number }>(
        transaction,
        `INSERT INTO dbo.Tickets
           (id_solicitante, id_equipo, id_categoria, asunto, descripcion_problema, como_ocurrio, prioridad, estado)
         VALUES
           (@id_solicitante, @id_equipo, @id_categoria, @asunto, @descripcion_problema, @como_ocurrio, @prioridad, N'ABIERTO');
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS id_ticket;`,
        {
          id_solicitante: user.id_usuario,
          id_equipo: dto.id_equipo,
          id_categoria: dto.id_categoria,
          asunto: dto.asunto,
          descripcion_problema: dto.descripcion_problema,
          como_ocurrio: dto.como_ocurrio ?? null,
          prioridad: dto.prioridad ?? 'MEDIA',
        },
      );

      const id = inserted!.id_ticket;

      if (file) {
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

      await recordKardex(transaction, {
        id_ticket: id,
        id_usuario_accion: user.id_usuario,
        estado_anterior: null,
        estado_nuevo: 'ABIERTO',
        accion: 'CREACION',
        observacion: `Ticket creado para el equipo ${asset.codigo_activo} - ${asset.nombre_equipo}`,
      });

      return id;
    });
  } catch (error) {
    removeUploadedFile(file?.path);
    throw error;
  }

  const detail = await getTicketDetail(user, idTicket);
  emitTicketCreated(eventPayload(detail.ticket));
  return detail;
}

export async function assignTicket(
  user: AuthUser,
  idTicket: number,
  dto: AssignTicketDto,
): Promise<TicketDetail> {
  const ticket = await getTicketRow(idTicket);

  if (['RESUELTO', 'CERRADO', 'CANCELADO'].includes(ticket.estado)) {
    throw ApiError.conflict('No se puede asignar un ticket en estado ' + ticket.estado);
  }

  const technician = await queryOne<{ id_usuario: number; nombre_completo: string }>(
    `SELECT u.id_usuario, u.nombre_completo
       FROM dbo.Usuarios u
       INNER JOIN dbo.Roles r ON r.id_rol = u.id_rol
      WHERE u.id_usuario = @id_usuario AND u.activo = 1 AND r.nombre_rol = N'TECNICO_IT'`,
    { id_usuario: dto.id_tecnico_asignado },
  );

  if (!technician) {
    throw ApiError.badRequest('El tecnico indicado no existe, esta inactivo o no tiene rol TECNICO_IT');
  }

  const nuevoEstado: TicketStatus = ticket.estado === 'ABIERTO' ? 'ASIGNADO' : ticket.estado;

  await withTransaction(async (transaction) => {
    await txQuery(
      transaction,
      `UPDATE dbo.Tickets
          SET id_tecnico_asignado = @id_tecnico_asignado,
              estado = @estado,
              fecha_asignacion = COALESCE(fecha_asignacion, SYSDATETIME()),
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
  });

  const detail = await getTicketDetail(user, idTicket);
  emitTicketAssigned(eventPayload(detail.ticket));
  emitTicketUpdated(eventPayload(detail.ticket));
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
  }

  await withTransaction(async (transaction) => {
    await txQuery(
      transaction,
      `UPDATE dbo.Tickets
          SET estado = @estado,
              fecha_resolucion = CASE WHEN @estado = N'RESUELTO' THEN SYSDATETIME() ELSE fecha_resolucion END,
              fecha_cierre = CASE WHEN @estado = N'CANCELADO' THEN SYSDATETIME() ELSE fecha_cierre END,
              fecha_actualizacion = SYSDATETIME()
        WHERE id_ticket = @id_ticket`,
      { id_ticket: idTicket, estado: dto.estado },
    );

    await recordKardex(transaction, {
      id_ticket: idTicket,
      id_usuario_accion: user.id_usuario,
      estado_anterior: ticket.estado,
      estado_nuevo: dto.estado,
      accion: 'CAMBIO_ESTADO',
      observacion: dto.observacion ?? `Estado actualizado de ${ticket.estado} a ${dto.estado}`,
    });
  });

  const detail = await getTicketDetail(user, idTicket);
  emitTicketUpdated(eventPayload(detail.ticket));
  return detail;
}

export async function addNote(
  user: AuthUser,
  idTicket: number,
  dto: AddNoteDto,
): Promise<TicketDetail> {
  const ticket = await getTicketRow(idTicket);
  assertCanParticipate(user, ticket);

  await withTransaction(async (transaction) => {
    await recordKardex(transaction, {
      id_ticket: idTicket,
      id_usuario_accion: user.id_usuario,
      estado_anterior: ticket.estado,
      estado_nuevo: ticket.estado,
      accion: 'NOTA',
      observacion: dto.observacion,
    });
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
    });
  } catch (error) {
    removeUploadedFile(file.path);
    throw error;
  }

  const detail = await getTicketDetail(user, idTicket);
  emitTicketUpdated({ ...eventPayload(detail.ticket), mensaje: 'Nueva evidencia adjunta' });
  return detail;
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
    scope =
      "(id_tecnico_asignado = @scope_tecnico OR (id_tecnico_asignado IS NULL AND estado = N'ABIERTO'))";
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
