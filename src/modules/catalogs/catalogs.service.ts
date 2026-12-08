import { query, queryOne } from '../../config/database';
import { ApiError } from '../../shared/errors';
import type { AuthUser } from '../../types/express';
import { AUDIT_ACTIONS, AUDIT_ENTITIES } from '../auditoria/auditoria.constants';
import { recordAudit } from '../auditoria/auditoria.service';
import type {
  CreateCategoryDto,
  CreateDepartmentDto,
  UpdateCategoryDto,
  UpdateDepartmentDto,
} from './catalogs.dto';

export interface Department {
  id_departamento: number;
  nombre_departamento: string;
  ubicacion_planta: string | null;
  activo: boolean;
  es_administracion: boolean;
}

export interface Category {
  id_categoria: number;
  nombre_categoria: string;
  descripcion: string | null;
  activo: boolean;
}

export interface CatalogOption {
  clave: string;
  etiqueta: string;
  color: string | null;
  orden: number;
  activo: boolean;
}

export interface TicketPriorityOption extends CatalogOption {
  es_predeterminada: boolean;
}

export interface NamedCatalogOption {
  id: number;
  nombre: string;
  orden: number;
  activo: boolean;
}

export interface TicketCatalog {
  estados: CatalogOption[];
  prioridades: TicketPriorityOption[];
  categoriasEquipo: NamedCatalogOption[];
  estadosOperativos: CatalogOption[];
  roles: Array<{ id: number; clave: string; etiqueta: string }>;
}

export async function listDepartments(onlyActive = false): Promise<Department[]> {
  return query<Department>(
    `SELECT id_departamento, nombre_departamento, ubicacion_planta,
            activo, es_administracion
       FROM dbo.Departamentos
      ${onlyActive ? 'WHERE activo = 1' : ''}
      ORDER BY nombre_departamento`,
  );
}

export async function getTicketCatalog(): Promise<TicketCatalog> {
  const [estados, prioridades, categoriasEquipo, estadosOperativos, roles] =
    await Promise.all([
      query<CatalogOption>(
        `SELECT clave, etiqueta, color, orden, activo
           FROM dbo.TicketEstados ORDER BY orden, clave`,
      ),
      query<TicketPriorityOption>(
        `SELECT clave, etiqueta, color, orden, es_predeterminada, activo
           FROM dbo.TicketPrioridades ORDER BY orden, clave`,
      ),
      query<NamedCatalogOption>(
        `SELECT id_categoria_equipo AS id, nombre, orden, activo
           FROM dbo.CategoriasEquipo ORDER BY orden, nombre`,
      ),
      query<CatalogOption>(
        `SELECT clave, etiqueta, CAST(NULL AS NVARCHAR(16)) AS color, orden, activo
           FROM dbo.EstadosOperativosEquipo ORDER BY orden, clave`,
      ),
      query<{ id: number; clave: string; etiqueta: string }>(
        `SELECT id_rol AS id, nombre_rol AS clave,
                COALESCE(descripcion, nombre_rol) AS etiqueta
           FROM dbo.Roles ORDER BY id_rol`,
      ),
    ]);

  return { estados, prioridades, categoriasEquipo, estadosOperativos, roles };
}

export async function createDepartment(
  dto: CreateDepartmentDto,
  actor: AuthUser,
): Promise<Department> {
  const duplicate = await queryOne<{ id_departamento: number }>(
    'SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = @nombre_departamento',
    { nombre_departamento: dto.nombre_departamento },
  );
  if (duplicate) throw ApiError.conflict('Ya existe un departamento con ese nombre');

  const inserted = await queryOne<{ id_departamento: number }>(
    `INSERT INTO dbo.Departamentos (nombre_departamento, ubicacion_planta, activo)
     VALUES (@nombre_departamento, @ubicacion_planta, @activo);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS id_departamento;`,
    {
      nombre_departamento: dto.nombre_departamento,
      ubicacion_planta: dto.ubicacion_planta ?? null,
      activo: dto.activo ?? true,
    },
  );

  const row = await queryOne<Department>(
    'SELECT id_departamento, nombre_departamento, ubicacion_planta, activo FROM dbo.Departamentos WHERE id_departamento = @id',
    { id: inserted!.id_departamento },
  );
  await recordAudit({
    entidad: AUDIT_ENTITIES.DEPARTAMENTO,
    registroId: row!.id_departamento,
    accion: AUDIT_ACTIONS.CREAR,
    actor,
    resumenDatos: { registro: row },
  });
  return row!;
}

export async function updateDepartment(
  id: number,
  dto: UpdateDepartmentDto,
  actor: AuthUser,
): Promise<Department> {
  const existing = await queryOne<Department>(
    'SELECT id_departamento, nombre_departamento, ubicacion_planta, activo FROM dbo.Departamentos WHERE id_departamento = @id',
    { id },
  );
  if (!existing) throw ApiError.notFound('Departamento no encontrado');

  const sets: string[] = [];
  const params: Record<string, unknown> = { id };

  if (dto.nombre_departamento !== undefined) {
    const duplicate = await queryOne<{ id_departamento: number }>(
      'SELECT id_departamento FROM dbo.Departamentos WHERE nombre_departamento = @nombre_departamento AND id_departamento <> @id',
      { nombre_departamento: dto.nombre_departamento, id },
    );
    if (duplicate) throw ApiError.conflict('Ya existe otro departamento con ese nombre');
    sets.push('nombre_departamento = @nombre_departamento');
    params.nombre_departamento = dto.nombre_departamento;
  }
  if (dto.ubicacion_planta !== undefined) {
    sets.push('ubicacion_planta = @ubicacion_planta');
    params.ubicacion_planta = dto.ubicacion_planta;
  }
  if (dto.activo !== undefined) {
    sets.push('activo = @activo');
    params.activo = dto.activo;
  }

  if (sets.length === 0) throw ApiError.badRequest('No se recibieron cambios para aplicar');

  await query(`UPDATE dbo.Departamentos SET ${sets.join(', ')} WHERE id_departamento = @id`, params);

  const updated = await queryOne<Department>(
    'SELECT id_departamento, nombre_departamento, ubicacion_planta, activo FROM dbo.Departamentos WHERE id_departamento = @id',
    { id },
  );
  await recordAudit({
    entidad: AUDIT_ENTITIES.DEPARTAMENTO,
    registroId: id,
    accion: dto.activo !== undefined && dto.activo !== existing.activo
      ? AUDIT_ACTIONS.CAMBIAR_ESTADO
      : AUDIT_ACTIONS.ACTUALIZAR,
    actor,
    resumenDatos: { anterior: existing, actualizado: updated, cambios: dto },
  });
  return updated!;
}

export async function listCategories(onlyActive = false): Promise<Category[]> {
  return query<Category>(
    `SELECT id_categoria, nombre_categoria, descripcion, activo
       FROM dbo.CategoriasProblema
      ${onlyActive ? 'WHERE activo = 1' : ''}
      ORDER BY nombre_categoria`,
  );
}

export async function createCategory(dto: CreateCategoryDto, actor: AuthUser): Promise<Category> {
  const duplicate = await queryOne<{ id_categoria: number }>(
    'SELECT id_categoria FROM dbo.CategoriasProblema WHERE nombre_categoria = @nombre_categoria',
    { nombre_categoria: dto.nombre_categoria },
  );
  if (duplicate) throw ApiError.conflict('Ya existe una categoria con ese nombre');

  const inserted = await queryOne<{ id_categoria: number }>(
    `INSERT INTO dbo.CategoriasProblema (nombre_categoria, descripcion, activo)
     VALUES (@nombre_categoria, @descripcion, @activo);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS id_categoria;`,
    {
      nombre_categoria: dto.nombre_categoria,
      descripcion: dto.descripcion ?? null,
      activo: dto.activo ?? true,
    },
  );

  const row = await queryOne<Category>(
    'SELECT id_categoria, nombre_categoria, descripcion, activo FROM dbo.CategoriasProblema WHERE id_categoria = @id',
    { id: inserted!.id_categoria },
  );
  await recordAudit({
    entidad: AUDIT_ENTITIES.CATEGORIA,
    registroId: row!.id_categoria,
    accion: AUDIT_ACTIONS.CREAR,
    actor,
    resumenDatos: { registro: row },
  });
  return row!;
}

export async function updateCategory(
  id: number,
  dto: UpdateCategoryDto,
  actor: AuthUser,
): Promise<Category> {
  const existing = await queryOne<Category>(
    'SELECT id_categoria, nombre_categoria, descripcion, activo FROM dbo.CategoriasProblema WHERE id_categoria = @id',
    { id },
  );
  if (!existing) throw ApiError.notFound('Categoria no encontrada');

  const sets: string[] = [];
  const params: Record<string, unknown> = { id };

  if (dto.nombre_categoria !== undefined) {
    const duplicate = await queryOne<{ id_categoria: number }>(
      'SELECT id_categoria FROM dbo.CategoriasProblema WHERE nombre_categoria = @nombre_categoria AND id_categoria <> @id',
      { nombre_categoria: dto.nombre_categoria, id },
    );
    if (duplicate) throw ApiError.conflict('Ya existe otra categoria con ese nombre');
    sets.push('nombre_categoria = @nombre_categoria');
    params.nombre_categoria = dto.nombre_categoria;
  }
  if (dto.descripcion !== undefined) {
    sets.push('descripcion = @descripcion');
    params.descripcion = dto.descripcion;
  }
  if (dto.activo !== undefined) {
    sets.push('activo = @activo');
    params.activo = dto.activo;
  }

  if (sets.length === 0) throw ApiError.badRequest('No se recibieron cambios para aplicar');

  await query(
    `UPDATE dbo.CategoriasProblema SET ${sets.join(', ')} WHERE id_categoria = @id`,
    params,
  );

  const updated = await queryOne<Category>(
    'SELECT id_categoria, nombre_categoria, descripcion, activo FROM dbo.CategoriasProblema WHERE id_categoria = @id',
    { id },
  );
  await recordAudit({
    entidad: AUDIT_ENTITIES.CATEGORIA,
    registroId: id,
    accion: dto.activo !== undefined && dto.activo !== existing.activo
      ? AUDIT_ACTIONS.CAMBIAR_ESTADO
      : AUDIT_ACTIONS.ACTUALIZAR,
    actor,
    resumenDatos: { anterior: existing, actualizado: updated, cambios: dto },
  });
  return updated!;
}
