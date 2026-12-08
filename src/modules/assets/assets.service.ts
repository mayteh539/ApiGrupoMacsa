import { query, queryOne, txQuery, withTransaction } from '../../config/database';
import { ApiError } from '../../shared/errors';
import { getPagination, paginated, type PaginatedResult } from '../../shared/pagination';
import type { AuthUser } from '../../types/express';
import { AUDIT_ACTIONS, AUDIT_ENTITIES } from '../auditoria/auditoria.constants';
import { recordAudit } from '../auditoria/auditoria.service';
import type { CreateAssetDto, ListAssetsQuery, UpdateAssetDto } from './assets.dto';

export interface Asset {
  id_equipo: number;
  codigo_activo: string;
  nombre_equipo: string;
  categoria: string;
  marca: string | null;
  modelo: string | null;
  serie: string | null;
  id_departamento: number;
  departamento: string;
  id_empleado_responsable: number | null;
  empleado_responsable: string | null;
  area_centro_costo_responsable: string | null;
  estado_operativo: string;
  activo: boolean;
  fecha_ingreso: string | null;
}

const BASE_SELECT = `
  SELECT e.id_equipo, e.codigo_activo, e.nombre_equipo, e.categoria, e.marca, e.modelo,
         e.serie, e.id_departamento, d.nombre_departamento AS departamento,
         e.id_empleado_responsable, er.nombre AS empleado_responsable,
         e.area_centro_costo_responsable,
         e.estado_operativo, e.activo, e.fecha_ingreso
    FROM dbo.Equipos e
    INNER JOIN dbo.Departamentos d ON d.id_departamento = e.id_departamento
    LEFT JOIN dbo.Empleados er ON er.id_empleado = e.id_empleado_responsable
`;

export async function listAssets(
  queryParams: ListAssetsQuery,
): Promise<PaginatedResult<Asset>> {
  const pagination = getPagination(queryParams as Record<string, unknown>);
  const conditions: string[] = ['1 = 1'];
  const params: Record<string, unknown> = {
    offset: pagination.offset,
    limit: pagination.limit,
  };

  if (queryParams.id_departamento) {
    conditions.push('e.id_departamento = @id_departamento');
    params.id_departamento = queryParams.id_departamento;
  }
  if (queryParams.categoria) {
    conditions.push('e.categoria = @categoria');
    params.categoria = queryParams.categoria;
  }
  if (queryParams.estado_operativo) {
    conditions.push('e.estado_operativo = @estado_operativo');
    params.estado_operativo = queryParams.estado_operativo;
  }
  if (queryParams.activo !== undefined) {
    conditions.push('e.activo = @activo');
    params.activo = queryParams.activo === 'true';
  }
  if (queryParams.search) {
    conditions.push(
      '(e.codigo_activo LIKE @search OR e.nombre_equipo LIKE @search OR e.serie LIKE @search OR e.marca LIKE @search)',
    );
    params.search = `%${queryParams.search}%`;
  }

  const where = conditions.join(' AND ');

  const countRow = await queryOne<{ total: number }>(
    `SELECT COUNT(*) AS total
       FROM dbo.Equipos e
       INNER JOIN dbo.Departamentos d ON d.id_departamento = e.id_departamento
      WHERE ${where}`,
    params,
  );

  const rows = await query<Asset>(
    `${BASE_SELECT}
      WHERE ${where}
      ORDER BY e.nombre_equipo
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
    params,
  );

  return paginated(rows, countRow?.total ?? 0, pagination);
}

export async function getAssetById(idEquipo: number): Promise<Asset> {
  const row = await queryOne<Asset>(`${BASE_SELECT} WHERE e.id_equipo = @id_equipo`, {
    id_equipo: idEquipo,
  });
  if (!row) throw ApiError.notFound('Equipo no encontrado');
  return row;
}

/** Catalogo minimo de equipos activos para el formulario de creacion de tickets. */
export interface TicketAssetOption {
  id_equipo: number;
  codigo_activo: string;
  nombre_equipo: string;
  departamento: string;
}

export async function listActiveEquipmentForTickets(): Promise<TicketAssetOption[]> {
  return query<TicketAssetOption>(
    `SELECT e.id_equipo, e.codigo_activo, e.nombre_equipo,
            d.nombre_departamento AS departamento
       FROM dbo.Equipos e
      INNER JOIN dbo.Departamentos d ON d.id_departamento = e.id_departamento
      WHERE e.activo = 1
      ORDER BY e.nombre_equipo`,
  );
}

export interface AssetHistoryItem {
  id_ticket: number;
  codigo_ticket: string;
  asunto: string;
  estado: string;
  fecha_creacion: string;
}

/** Historial de tickets de un equipo (ficha de consulta para tecnico y administrador). */
export async function getAssetHistory(idEquipo: number): Promise<AssetHistoryItem[]> {
  await getAssetById(idEquipo);
  return query<AssetHistoryItem>(
    `SELECT TOP (50) id_ticket, codigo_ticket, asunto, estado, fecha_creacion
       FROM dbo.vw_TicketsDetalle
      WHERE id_equipo = @id_equipo
      ORDER BY fecha_creacion DESC, id_ticket DESC`,
    { id_equipo: idEquipo },
  );
}

async function assertDepartmentExists(idDepartamento: number): Promise<void> {
  const row = await queryOne<{ id_departamento: number }>(
    'SELECT id_departamento FROM dbo.Departamentos WHERE id_departamento = @id_departamento',
    { id_departamento: idDepartamento },
  );
  if (!row) throw ApiError.badRequest('El departamento indicado no existe');
}

/** La categoria del equipo debe existir en el catalogo, no ser texto libre. */
async function resolveCategoriaEquipo(nombre: string): Promise<number> {
  const row = await queryOne<{ id_categoria_equipo: number }>(
    `SELECT id_categoria_equipo FROM dbo.CategoriasEquipo
      WHERE nombre = @nombre AND activo = 1`,
    { nombre },
  );
  if (!row) {
    throw ApiError.badRequest('La categoria de equipo indicada no existe en el catalogo');
  }
  return row.id_categoria_equipo;
}

/** Valida al empleado responsable y congela su centro de costo en el equipo. */
async function resolveEmployeeResponsable(
  idEmpleado: number | null | undefined,
): Promise<{ id: number | null; area: string | null }> {
  if (idEmpleado == null) return { id: null, area: null };

  const row = await queryOne<{
    id_empleado: number;
    activo: boolean;
    area_centro_costo: string;
  }>(
    `SELECT id_empleado, activo, area_centro_costo
       FROM dbo.Empleados WHERE id_empleado = @id_empleado`,
    { id_empleado: idEmpleado },
  );
  if (!row) throw ApiError.badRequest('El empleado responsable indicado no existe');
  if (!row.activo) {
    throw ApiError.conflict('El empleado responsable indicado esta inactivo');
  }
  return { id: row.id_empleado, area: row.area_centro_costo };
}

export async function createAsset(dto: CreateAssetDto, actor: AuthUser): Promise<Asset> {
  await assertDepartmentExists(dto.id_departamento);
  const idCategoriaEquipo = await resolveCategoriaEquipo(dto.categoria);
  const responsable = await resolveEmployeeResponsable(dto.id_empleado_responsable);

  const duplicate = await queryOne<{ id_equipo: number }>(
    'SELECT id_equipo FROM dbo.Equipos WHERE codigo_activo = @codigo_activo',
    { codigo_activo: dto.codigo_activo },
  );
  if (duplicate) throw ApiError.conflict('Ya existe un equipo con ese codigo de activo');

  const inserted = await queryOne<{ id_equipo: number }>(
    `INSERT INTO dbo.Equipos
       (codigo_activo, nombre_equipo, categoria, id_categoria_equipo, marca, modelo, serie, id_departamento,
        id_empleado_responsable, area_centro_costo_responsable,
        estado_operativo, activo, fecha_ingreso)
     VALUES
       (@codigo_activo, @nombre_equipo, @categoria, @id_categoria_equipo, @marca, @modelo, @serie, @id_departamento,
        @id_empleado_responsable, @area_centro_costo_responsable,
        @estado_operativo, @activo, @fecha_ingreso);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS id_equipo;`,
    {
      codigo_activo: dto.codigo_activo,
      nombre_equipo: dto.nombre_equipo,
      categoria: dto.categoria,
      id_categoria_equipo: idCategoriaEquipo,
      marca: dto.marca ?? null,
      modelo: dto.modelo ?? null,
      serie: dto.serie ?? null,
      id_departamento: dto.id_departamento,
      id_empleado_responsable: responsable.id,
      area_centro_costo_responsable: responsable.area,
      estado_operativo: dto.estado_operativo ?? 'OPERATIVO',
      activo: dto.activo ?? true,
      fecha_ingreso: dto.fecha_ingreso ?? null,
    },
  );

  const asset = await getAssetById(inserted!.id_equipo);
  await recordAudit({
    entidad: AUDIT_ENTITIES.EQUIPO,
    registroId: asset.id_equipo,
    accion: AUDIT_ACTIONS.CREAR,
    actor,
    resumenDatos: { registro: asset },
  });
  return asset;
}

export async function updateAsset(
  idEquipo: number,
  dto: UpdateAssetDto,
  actor: AuthUser,
): Promise<Asset> {
  const anterior = await getAssetById(idEquipo);

  if (dto.id_departamento !== undefined) await assertDepartmentExists(dto.id_departamento);
  const responsable =
    dto.id_empleado_responsable !== undefined
      ? await resolveEmployeeResponsable(dto.id_empleado_responsable)
      : null;

  if (dto.codigo_activo !== undefined) {
    const duplicate = await queryOne<{ id_equipo: number }>(
      'SELECT id_equipo FROM dbo.Equipos WHERE codigo_activo = @codigo_activo AND id_equipo <> @id_equipo',
      { codigo_activo: dto.codigo_activo, id_equipo: idEquipo },
    );
    if (duplicate) throw ApiError.conflict('Ya existe otro equipo con ese codigo de activo');
  }

  const sets: string[] = [];
  const params: Record<string, unknown> = { id_equipo: idEquipo };

  const assign = (column: string, value: unknown): void => {
    sets.push(`${column} = @${column}`);
    params[column] = value;
  };

  if (dto.codigo_activo !== undefined) assign('codigo_activo', dto.codigo_activo);
  if (dto.nombre_equipo !== undefined) assign('nombre_equipo', dto.nombre_equipo);
  if (dto.categoria !== undefined) {
    assign('categoria', dto.categoria);
    assign('id_categoria_equipo', await resolveCategoriaEquipo(dto.categoria));
  }
  if (dto.marca !== undefined) assign('marca', dto.marca);
  if (dto.modelo !== undefined) assign('modelo', dto.modelo);
  if (dto.serie !== undefined) assign('serie', dto.serie);
  if (dto.id_departamento !== undefined) assign('id_departamento', dto.id_departamento);
  if (dto.id_empleado_responsable !== undefined) {
    assign('id_empleado_responsable', responsable?.id ?? null);
    assign('area_centro_costo_responsable', responsable?.area ?? null);
  }
  if (dto.estado_operativo !== undefined) assign('estado_operativo', dto.estado_operativo);
  if (dto.activo !== undefined) assign('activo', dto.activo);
  if (dto.fecha_ingreso !== undefined) assign('fecha_ingreso', dto.fecha_ingreso);

  if (sets.length === 0) throw ApiError.badRequest('No se recibieron cambios para aplicar');

  await query(`UPDATE dbo.Equipos SET ${sets.join(', ')} WHERE id_equipo = @id_equipo`, params);

  const actualizado = await getAssetById(idEquipo);
  const cambioEstado = dto.activo !== undefined && dto.activo !== anterior.activo;
  await recordAudit({
    entidad: AUDIT_ENTITIES.EQUIPO,
    registroId: idEquipo,
    accion: cambioEstado ? AUDIT_ACTIONS.CAMBIAR_ESTADO : AUDIT_ACTIONS.ACTUALIZAR,
    actor,
    resumenDatos: { anterior, actualizado, cambios: dto },
  });
  return actualizado;
}

export async function deactivateAsset(idEquipo: number, actor: AuthUser): Promise<void> {
  const anterior = await getAssetById(idEquipo);

  await withTransaction(async (transaction) => {
    // Snapshot completo antes de la baja logica; sin FK el historial sobrevive.
    await recordAudit(
      {
        entidad: AUDIT_ENTITIES.EQUIPO,
        registroId: idEquipo,
        accion: AUDIT_ACTIONS.ELIMINAR,
        actor,
        resumenDatos: { registro: anterior, motivo: 'Baja logica del equipo' },
      },
      transaction,
    );

    await txQuery(
      transaction,
      'UPDATE dbo.Equipos SET activo = 0 WHERE id_equipo = @id_equipo',
      { id_equipo: idEquipo },
    );
  });
}
