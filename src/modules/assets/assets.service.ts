import { query, queryOne } from '../../config/database';
import { ApiError } from '../../shared/errors';
import { getPagination, paginated, type PaginatedResult } from '../../shared/pagination';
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
  estado_operativo: string;
  activo: boolean;
  fecha_ingreso: string | null;
}

const BASE_SELECT = `
  SELECT e.id_equipo, e.codigo_activo, e.nombre_equipo, e.categoria, e.marca, e.modelo,
         e.serie, e.id_departamento, d.nombre_departamento AS departamento,
         e.estado_operativo, e.activo, e.fecha_ingreso
    FROM dbo.Equipos e
    INNER JOIN dbo.Departamentos d ON d.id_departamento = e.id_departamento
`;

export async function listAssets(
  queryParams: ListAssetsQuery,
  onlyActive = false,
): Promise<PaginatedResult<Asset>> {
  const pagination = getPagination(queryParams as Record<string, unknown>);
  const conditions: string[] = ['1 = 1'];
  const params: Record<string, unknown> = {
    offset: pagination.offset,
    limit: pagination.limit,
  };

  if (onlyActive) conditions.push('e.activo = 1');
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

async function assertDepartmentExists(idDepartamento: number): Promise<void> {
  const row = await queryOne<{ id_departamento: number }>(
    'SELECT id_departamento FROM dbo.Departamentos WHERE id_departamento = @id_departamento',
    { id_departamento: idDepartamento },
  );
  if (!row) throw ApiError.badRequest('El departamento indicado no existe');
}

export async function createAsset(dto: CreateAssetDto): Promise<Asset> {
  await assertDepartmentExists(dto.id_departamento);

  const duplicate = await queryOne<{ id_equipo: number }>(
    'SELECT id_equipo FROM dbo.Equipos WHERE codigo_activo = @codigo_activo',
    { codigo_activo: dto.codigo_activo },
  );
  if (duplicate) throw ApiError.conflict('Ya existe un equipo con ese codigo de activo');

  const inserted = await queryOne<{ id_equipo: number }>(
    `INSERT INTO dbo.Equipos
       (codigo_activo, nombre_equipo, categoria, marca, modelo, serie, id_departamento,
        estado_operativo, activo, fecha_ingreso)
     VALUES
       (@codigo_activo, @nombre_equipo, @categoria, @marca, @modelo, @serie, @id_departamento,
        @estado_operativo, @activo, @fecha_ingreso);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS id_equipo;`,
    {
      codigo_activo: dto.codigo_activo,
      nombre_equipo: dto.nombre_equipo,
      categoria: dto.categoria,
      marca: dto.marca ?? null,
      modelo: dto.modelo ?? null,
      serie: dto.serie ?? null,
      id_departamento: dto.id_departamento,
      estado_operativo: dto.estado_operativo ?? 'OPERATIVO',
      activo: dto.activo ?? true,
      fecha_ingreso: dto.fecha_ingreso ?? null,
    },
  );

  return getAssetById(inserted!.id_equipo);
}

export async function updateAsset(idEquipo: number, dto: UpdateAssetDto): Promise<Asset> {
  await getAssetById(idEquipo);

  if (dto.id_departamento !== undefined) await assertDepartmentExists(dto.id_departamento);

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
  if (dto.categoria !== undefined) assign('categoria', dto.categoria);
  if (dto.marca !== undefined) assign('marca', dto.marca);
  if (dto.modelo !== undefined) assign('modelo', dto.modelo);
  if (dto.serie !== undefined) assign('serie', dto.serie);
  if (dto.id_departamento !== undefined) assign('id_departamento', dto.id_departamento);
  if (dto.estado_operativo !== undefined) assign('estado_operativo', dto.estado_operativo);
  if (dto.activo !== undefined) assign('activo', dto.activo);
  if (dto.fecha_ingreso !== undefined) assign('fecha_ingreso', dto.fecha_ingreso);

  if (sets.length === 0) throw ApiError.badRequest('No se recibieron cambios para aplicar');

  await query(`UPDATE dbo.Equipos SET ${sets.join(', ')} WHERE id_equipo = @id_equipo`, params);
  return getAssetById(idEquipo);
}

export async function deactivateAsset(idEquipo: number): Promise<void> {
  await getAssetById(idEquipo);
  await query('UPDATE dbo.Equipos SET activo = 0 WHERE id_equipo = @id_equipo', {
    id_equipo: idEquipo,
  });
}
