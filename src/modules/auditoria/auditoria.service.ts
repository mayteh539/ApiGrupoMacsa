import type { Transaction } from 'mssql';
import { getPool, query, queryOne, sql } from '../../config/database';
import { getPagination, paginated, type PaginatedResult } from '../../shared/pagination';
import type { AuthUser } from '../../types/express';
import { AUDIT_ROLE_LABELS, type AuditAction, type AuditEntity } from './auditoria.constants';
import type { ListAuditQuery } from './auditoria.dto';

export interface AuditEvent {
  id_auditoria: number;
  entidad: AuditEntity;
  registro_id: number;
  accion: AuditAction;
  id_usuario_actor: number | null;
  nombre_actor: string | null;
  rol_actor: string | null;
  rol_actor_label: string;
  resumen_datos: string;
  fecha_evento: string;
}

export interface AuditInput {
  entidad: AuditEntity;
  registroId: number;
  accion: AuditAction;
  actor: AuthUser;
  /** Snapshot legible del registro afectado (se serializa como JSON). */
  resumenDatos: unknown;
}

interface AuditRow {
  id_auditoria: number;
  entidad: AuditEntity;
  registro_id: number;
  accion: AuditAction;
  id_usuario_actor: number | null;
  nombre_actor: string | null;
  rol_actor: string | null;
  resumen_datos: string;
  fecha_evento: string;
}

function serializeResumen(value: unknown): string {
  try {
    return JSON.stringify(value ?? null) ?? 'null';
  } catch {
    return JSON.stringify({ detalle: String(value) });
  }
}

/**
 * fecha_evento ya esta en hora local de Honduras (UTC-6) en SQL Server.
 * Se devuelve sin sufijo Z para que el cliente no vuelva a convertirla a su
 * zona horaria y la muestre con el desplazamiento correcto.
 */
function serializeFechaEvento(value: unknown): string {
  if (!(value instanceof Date)) return String(value ?? '');
  const dos = (numero: number) => String(numero).padStart(2, '0');
  return (
    `${value.getUTCFullYear()}-${dos(value.getUTCMonth() + 1)}-${dos(value.getUTCDate())}` +
    `T${dos(value.getUTCHours())}:${dos(value.getUTCMinutes())}:${dos(value.getUTCSeconds())}`
  );
}

function toEvent(row: AuditRow): AuditEvent {
  return {
    ...row,
    fecha_evento: serializeFechaEvento(row.fecha_evento),
    rol_actor_label:
      (row.rol_actor && AUDIT_ROLE_LABELS[row.rol_actor]) || row.rol_actor || 'Sin rol',
  };
}

/**
 * Escribe un evento de auditoria. Si se recibe una transaccion, el insert
 * comparte la unidad de trabajo con la mutacion que se va a auditar.
 */
export async function recordAudit(
  input: AuditInput,
  transaction?: Transaction,
): Promise<void> {
  const request = transaction ? new sql.Request(transaction) : (await getPool()).request();

  request.input('entidad', sql.NVarChar(50), input.entidad);
  request.input('registro_id', sql.Int, input.registroId);
  request.input('accion', sql.NVarChar(30), input.accion);
  request.input('id_usuario_actor', sql.Int, input.actor.id_usuario);
  request.input('nombre_actor', sql.NVarChar(120), input.actor.nombre_completo);
  request.input('rol_actor', sql.NVarChar(50), input.actor.rol);
  request.input('resumen_datos', sql.NVarChar(sql.MAX), serializeResumen(input.resumenDatos));

  // Honduras no usa horario de verano: UTC-6 fijo, sin depender del servidor.
  await request.query(`
    INSERT INTO dbo.AuditoriaAcciones
      (entidad, registro_id, accion, id_usuario_actor, nombre_actor, rol_actor, resumen_datos, fecha_evento)
    VALUES
      (@entidad, @registro_id, @accion, @id_usuario_actor, @nombre_actor, @rol_actor, @resumen_datos,
       DATEADD(HOUR, -6, SYSUTCDATETIME()))
  `);
}

/** Consulta paginada del historial global con filtros combinables. */
export async function listAuditEvents(
  params: ListAuditQuery,
): Promise<PaginatedResult<AuditEvent>> {
  const pagination = getPagination(params as Record<string, unknown>);
  const conditions: string[] = ['1 = 1'];
  const values: Record<string, unknown> = {
    offset: pagination.offset,
    limit: pagination.limit,
  };

  if (params.desde) {
    conditions.push('a.fecha_evento >= @desde');
    values.desde = params.desde;
  }
  if (params.hasta) {
    const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(params.hasta);
    conditions.push(
      soloFecha
        ? 'a.fecha_evento < DATEADD(DAY, 1, CAST(@hasta AS date))'
        : 'a.fecha_evento <= @hasta',
    );
    values.hasta = params.hasta;
  }
  if (params.rol) {
    conditions.push('a.rol_actor = @rol');
    values.rol = params.rol;
  }
  if (params.id_usuario_actor !== undefined) {
    conditions.push('a.id_usuario_actor = @id_usuario_actor');
    values.id_usuario_actor = params.id_usuario_actor;
  }
  if (params.entidad) {
    conditions.push('a.entidad = @entidad');
    values.entidad = params.entidad;
  }
  if (params.accion) {
    conditions.push('a.accion = @accion');
    values.accion = params.accion;
  }
  if (params.solo_eliminaciones === 'true') {
    conditions.push("a.accion = N'ELIMINAR'");
  }
  if (params.search) {
    conditions.push('(a.nombre_actor LIKE @search OR a.resumen_datos LIKE @search)');
    values.search = `%${params.search}%`;
  }

  const where = conditions.join(' AND ');
  const countRow = await queryOne<{ total: number }>(
    `SELECT COUNT(*) AS total FROM dbo.AuditoriaAcciones a WHERE ${where}`,
    values,
  );
  const rows = await query<AuditRow>(
    `SELECT a.id_auditoria, a.entidad, a.registro_id, a.accion,
            a.id_usuario_actor, a.nombre_actor, a.rol_actor,
            a.resumen_datos, a.fecha_evento
       FROM dbo.AuditoriaAcciones a
      WHERE ${where}
      ORDER BY a.fecha_evento DESC, a.id_auditoria DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
    values,
  );

  return paginated(
    rows.map(toEvent),
    countRow?.total ?? 0,
    pagination,
  );
}
