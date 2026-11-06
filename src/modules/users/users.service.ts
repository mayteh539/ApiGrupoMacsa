import bcrypt from 'bcryptjs';
import { query, queryOne } from '../../config/database';
import type { Role } from '../../constants/roles.constant';
import { ApiError } from '../../shared/errors';
import { getPagination, paginated, type PaginatedResult } from '../../shared/pagination';
import type { CreateUserDto, ListUsersQuery, UpdateUserDto } from './users.dto';

export interface UserListItem {
  id_usuario: number;
  id_rol: number;
  id_departamento: number;
  nombre_completo: string;
  usuario: string;
  correo: string | null;
  telefono: string | null;
  activo: boolean;
  fecha_creacion: string;
  ultimo_acceso: string | null;
  rol: Role;
  departamento: string;
}

interface UserRow {
  id_usuario: number;
  id_rol: number;
  id_departamento: number;
  nombre_completo: string;
  usuario: string;
  correo: string | null;
  telefono: string | null;
  activo: boolean;
  fecha_creacion: string;
  ultimo_acceso: string | null;
  rol: Role;
  departamento: string;
}

const BASE_SELECT = `
  SELECT u.id_usuario, u.id_rol, u.id_departamento, u.nombre_completo, u.usuario,
         u.correo, u.telefono, u.activo, u.fecha_creacion, u.ultimo_acceso,
         r.nombre_rol AS rol, d.nombre_departamento AS departamento
    FROM dbo.Usuarios u
    INNER JOIN dbo.Roles r ON r.id_rol = u.id_rol
    INNER JOIN dbo.Departamentos d ON d.id_departamento = u.id_departamento
`;

function mapUser(row: UserRow): UserListItem {
  return { ...row };
}

export async function listUsers(queryParams: ListUsersQuery): Promise<PaginatedResult<UserListItem>> {
  const pagination = getPagination(queryParams as Record<string, unknown>);
  const conditions: string[] = ['1 = 1'];
  const params: Record<string, unknown> = {
    offset: pagination.offset,
    limit: pagination.limit,
  };

  if (queryParams.rol) {
    conditions.push('r.nombre_rol = @rol');
    params.rol = queryParams.rol;
  }
  if (queryParams.activo !== undefined) {
    conditions.push('u.activo = @activo');
    params.activo = queryParams.activo === 'true';
  }
  if (queryParams.search) {
    conditions.push('(u.nombre_completo LIKE @search OR u.usuario LIKE @search OR u.correo LIKE @search)');
    params.search = `%${queryParams.search}%`;
  }

  const where = conditions.join(' AND ');

  const countRow = await queryOne<{ total: number }>(
    `SELECT COUNT(*) AS total FROM dbo.Usuarios u
       INNER JOIN dbo.Roles r ON r.id_rol = u.id_rol
       INNER JOIN dbo.Departamentos d ON d.id_departamento = u.id_departamento
      WHERE ${where}`,
    params,
  );

  const rows = await query<UserRow>(
    `${BASE_SELECT}
      WHERE ${where}
      ORDER BY u.nombre_completo
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`,
    params,
  );

  return paginated(rows.map(mapUser), countRow?.total ?? 0, pagination);
}

export async function getUserById(idUsuario: number): Promise<UserListItem> {
  const row = await queryOne<UserRow>(`${BASE_SELECT} WHERE u.id_usuario = @id_usuario`, {
    id_usuario: idUsuario,
  });
  if (!row) throw ApiError.notFound('Usuario no encontrado');
  return mapUser(row);
}

export async function listTechnicians(): Promise<UserListItem[]> {
  const rows = await query<UserRow>(
    `${BASE_SELECT}
      WHERE r.nombre_rol = N'TECNICO_IT' AND u.activo = 1
      ORDER BY u.nombre_completo`,
  );
  return rows.map(mapUser);
}

async function assertRoleExists(idRol: number): Promise<void> {
  const row = await queryOne<{ id_rol: number }>('SELECT id_rol FROM dbo.Roles WHERE id_rol = @id_rol', {
    id_rol: idRol,
  });
  if (!row) throw ApiError.badRequest('El rol indicado no existe');
}

async function assertDepartmentExists(idDepartamento: number): Promise<void> {
  const row = await queryOne<{ id_departamento: number }>(
    'SELECT id_departamento FROM dbo.Departamentos WHERE id_departamento = @id_departamento',
    { id_departamento: idDepartamento },
  );
  if (!row) throw ApiError.badRequest('El departamento indicado no existe');
}

export async function createUser(dto: CreateUserDto): Promise<UserListItem> {
  await assertRoleExists(dto.id_rol);
  await assertDepartmentExists(dto.id_departamento);

  const duplicate = await queryOne<{ id_usuario: number }>(
    'SELECT id_usuario FROM dbo.Usuarios WHERE usuario = @usuario OR (@correo IS NOT NULL AND correo = @correo)',
    { usuario: dto.usuario, correo: dto.correo ?? null },
  );
  if (duplicate) throw ApiError.conflict('Ya existe un usuario con ese nombre de usuario o correo');

  const passwordHash = await bcrypt.hash(dto.password, 12);

  const inserted = await queryOne<{ id_usuario: number }>(
    `INSERT INTO dbo.Usuarios
       (id_rol, id_departamento, nombre_completo, usuario, password_hash, correo, telefono, activo)
     VALUES
       (@id_rol, @id_departamento, @nombre_completo, @usuario, @password_hash, @correo, @telefono, 1);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS id_usuario;`,
    {
      id_rol: dto.id_rol,
      id_departamento: dto.id_departamento,
      nombre_completo: dto.nombre_completo,
      usuario: dto.usuario,
      password_hash: passwordHash,
      correo: dto.correo ?? null,
      telefono: dto.telefono ?? null,
    },
  );

  return getUserById(inserted!.id_usuario);
}

export async function updateUser(
  idUsuario: number,
  dto: UpdateUserDto,
  actorId: number,
): Promise<UserListItem> {
  await getUserById(idUsuario);

  if (dto.activo === false && idUsuario === actorId) {
    throw ApiError.conflict('No puede desactivar su propio usuario');
  }

  if (dto.id_rol !== undefined) await assertRoleExists(dto.id_rol);
  if (dto.id_departamento !== undefined) await assertDepartmentExists(dto.id_departamento);

  if (dto.usuario || dto.correo !== undefined) {
    const duplicate = await queryOne<{ id_usuario: number }>(
      `SELECT id_usuario FROM dbo.Usuarios
        WHERE id_usuario <> @id_usuario
          AND (usuario = @usuario OR (@correo IS NOT NULL AND correo = @correo))`,
      {
        id_usuario: idUsuario,
        usuario: dto.usuario ?? '',
        correo: dto.correo ?? null,
      },
    );
    if (duplicate) throw ApiError.conflict('Ya existe otro usuario con ese nombre de usuario o correo');
  }

  const sets: string[] = [];
  const params: Record<string, unknown> = { id_usuario: idUsuario };

  if (dto.id_rol !== undefined) {
    sets.push('id_rol = @id_rol');
    params.id_rol = dto.id_rol;
  }
  if (dto.id_departamento !== undefined) {
    sets.push('id_departamento = @id_departamento');
    params.id_departamento = dto.id_departamento;
  }
  if (dto.nombre_completo !== undefined) {
    sets.push('nombre_completo = @nombre_completo');
    params.nombre_completo = dto.nombre_completo;
  }
  if (dto.usuario !== undefined) {
    sets.push('usuario = @usuario');
    params.usuario = dto.usuario;
  }
  if (dto.correo !== undefined) {
    sets.push('correo = @correo');
    params.correo = dto.correo;
  }
  if (dto.telefono !== undefined) {
    sets.push('telefono = @telefono');
    params.telefono = dto.telefono;
  }
  if (dto.activo !== undefined) {
    sets.push('activo = @activo');
    params.activo = dto.activo;
  }
  if (dto.password) {
    sets.push('password_hash = @password_hash');
    params.password_hash = await bcrypt.hash(dto.password, 12);
  }

  if (sets.length === 0) throw ApiError.badRequest('No se recibieron cambios para aplicar');

  await query(`UPDATE dbo.Usuarios SET ${sets.join(', ')} WHERE id_usuario = @id_usuario`, params);
  return getUserById(idUsuario);
}
