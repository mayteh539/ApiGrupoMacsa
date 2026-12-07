import { query, queryOne } from '../../config/database';
import { ApiError } from '../../shared/errors';
import { getPagination, paginated, type PaginatedResult } from '../../shared/pagination';
import type {
  CreateEmployeeDto,
  ListEmployeesQuery,
  UpdateEmployeeDto,
} from './empleados.dto';

export interface Employee {
  id_empleado: number;
  nombre: string;
  puesto: string;
  area_centro_costo: string;
  es_personal_it: boolean;
  correo: string | null;
  telefono: string | null;
  activo: boolean;
  fecha_creacion: string;
  fecha_actualizacion: string;
  tiene_usuario: boolean;
  id_usuario: number | null;
}

type EmployeeRow = Employee;

const BASE_SELECT = `
  SELECT e.id_empleado, e.nombre, e.puesto, e.area_centro_costo,
         e.es_personal_it, e.correo, e.telefono, e.activo,
         e.fecha_creacion, e.fecha_actualizacion,
         CASE WHEN u.id_usuario IS NULL THEN 0 ELSE 1 END AS tiene_usuario,
         u.id_usuario
    FROM dbo.Empleados e
    LEFT JOIN dbo.Usuarios u ON u.id_empleado = e.id_empleado
`;

export async function listEmployees(
  params: ListEmployeesQuery,
): Promise<PaginatedResult<Employee>> {
  const pagination = getPagination(params as Record<string, unknown>);
  const conditions: string[] = ['1 = 1'];
  const values: Record<string, unknown> = {
    offset: pagination.offset,
    limit: pagination.limit,
  };

  if (params.search) {
    conditions.push(
      '(e.nombre LIKE @search OR e.puesto LIKE @search OR e.area_centro_costo LIKE @search)',
    );
    values.search = `%${params.search}%`;
  }
  if (params.solo_it !== undefined) {
    conditions.push('e.es_personal_it = @solo_it');
    values.solo_it = params.solo_it === 'true';
  }
  if (params.activo !== undefined) {
    conditions.push('e.activo = @activo');
    values.activo = params.activo === 'true';
  }
  if (params.sin_usuario !== undefined) {
    conditions.push(
      params.sin_usuario === 'true'
        ? 'u.id_usuario IS NULL'
        : 'u.id_usuario IS NOT NULL',
    );
  }

  const where = conditions.join(' AND ');
  const countRow = await queryOne<{ total: number }>(
    `SELECT COUNT(*) AS total
       FROM dbo.Empleados e
       LEFT JOIN dbo.Usuarios u ON u.id_empleado = e.id_empleado
      WHERE ${where}`,
    values,
  );
  const rows = await query<EmployeeRow>(
    `${BASE_SELECT} WHERE ${where} ORDER BY e.nombre OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
    values,
  );

  return paginated(rows, countRow?.total ?? 0, pagination);
}

/** Catalogo para el formulario de alta de usuarios: empleados sin cuenta. */
export async function listForUser(): Promise<Employee[]> {
  return query<EmployeeRow>(
    `${BASE_SELECT}
      WHERE e.activo = 1 AND u.id_usuario IS NULL
      ORDER BY e.es_personal_it DESC, e.nombre`,
  );
}

export async function getEmployeeById(idEmpleado: number): Promise<Employee> {
  const row = await queryOne<EmployeeRow>(
    `${BASE_SELECT} WHERE e.id_empleado = @id_empleado`,
    { id_empleado: idEmpleado },
  );
  if (!row) throw ApiError.notFound('Empleado no encontrado');
  return row;
}

export async function createEmployee(dto: CreateEmployeeDto): Promise<Employee> {
  const correo = dto.correo?.trim() || null;
  if (correo) {
    const duplicate = await queryOne<{ id_empleado: number }>(
      'SELECT id_empleado FROM dbo.Empleados WHERE correo = @correo',
      { correo },
    );
    if (duplicate) throw ApiError.conflict('Ya existe un empleado con ese correo');
  }

  const inserted = await queryOne<{ id_empleado: number }>(
    `INSERT INTO dbo.Empleados
       (nombre, puesto, area_centro_costo, es_personal_it, correo, telefono, activo)
     VALUES
       (@nombre, @puesto, @area_centro_costo, @es_personal_it, @correo, @telefono, @activo);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS id_empleado;`,
    {
      nombre: dto.nombre,
      puesto: dto.puesto,
      area_centro_costo: dto.area_centro_costo,
      es_personal_it: dto.es_personal_it ?? false,
      correo,
      telefono: dto.telefono?.trim() || null,
      activo: dto.activo ?? true,
    },
  );

  return getEmployeeById(inserted!.id_empleado);
}

export async function updateEmployee(
  idEmpleado: number,
  dto: UpdateEmployeeDto,
): Promise<Employee> {
  await getEmployeeById(idEmpleado);

  const sets: string[] = [];
  const values: Record<string, unknown> = { id_empleado: idEmpleado };

  const fields: Array<keyof UpdateEmployeeDto> = [
    'nombre',
    'puesto',
    'area_centro_costo',
    'es_personal_it',
    'correo',
    'telefono',
    'activo',
  ];
  for (const field of fields) {
    if (dto[field] !== undefined) {
      sets.push(`${field} = @${field}`);
      values[field] = dto[field];
    }
  }

  if (sets.length === 0) throw ApiError.badRequest('No se recibieron cambios para aplicar');

  if (values.correo) {
    const duplicate = await queryOne<{ id_empleado: number }>(
      'SELECT id_empleado FROM dbo.Empleados WHERE correo = @correo AND id_empleado <> @id_empleado',
      values,
    );
    if (duplicate) throw ApiError.conflict('Ya existe otro empleado con ese correo');
  }

  sets.push('fecha_actualizacion = SYSDATETIME()');
  await query(
    `UPDATE dbo.Empleados SET ${sets.join(', ')} WHERE id_empleado = @id_empleado`,
    values,
  );

  return getEmployeeById(idEmpleado);
}

/** Baja logica: se conserva la trazabilidad aunque la persona deje la empresa. */
export async function deactivateEmployee(idEmpleado: number): Promise<Employee> {
  await getEmployeeById(idEmpleado);
  await query(
    `UPDATE dbo.Empleados
        SET activo = 0, fecha_actualizacion = SYSDATETIME()
      WHERE id_empleado = @id_empleado`,
    { id_empleado: idEmpleado },
  );
  return getEmployeeById(idEmpleado);
}
