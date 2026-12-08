import bcrypt from 'bcryptjs';
import { query, queryOne } from '../../config/database';
import { ROLES, type Role } from '../../constants/roles.constant';
import { ApiError } from '../../shared/errors';
import { getPagination, paginated, type PaginatedResult } from '../../shared/pagination';
import type { AuthUser } from '../../types/express';
import { AUDIT_ACTIONS, AUDIT_ENTITIES, type AuditAction } from '../auditoria/auditoria.constants';
import { recordAudit } from '../auditoria/auditoria.service';
import type {
  CreateUserDto,
  ListUsersQuery,
  UpdateUserDto,
  UserPermissionsDto,
} from './users.dto';

export interface UserPermissions {
  puede_pausar: boolean;
  puede_reanudar: boolean;
  puede_reasignar: boolean;
  puede_resolver: boolean;
}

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
  id_empleado: number | null;
  empleado_nombre: string | null;
  puesto: string | null;
  area_centro_costo: string | null;
  es_personal_it: boolean | null;
  permisos: UserPermissions;
}

interface UserRow extends Omit<UserListItem, 'permisos'> {
  perm_puede_pausar: boolean;
  perm_puede_reanudar: boolean;
  perm_puede_reasignar: boolean;
  perm_puede_resolver: boolean;
}

const BASE_SELECT = `
  SELECT u.id_usuario, u.id_rol, u.id_departamento, u.nombre_completo, u.usuario,
         u.correo, u.telefono, u.activo, u.fecha_creacion, u.ultimo_acceso,
         r.nombre_rol AS rol, d.nombre_departamento AS departamento,
         u.id_empleado, e.nombre AS empleado_nombre, e.puesto,
         e.area_centro_costo, e.es_personal_it,
         ISNULL(p.puede_pausar, 1)    AS perm_puede_pausar,
         ISNULL(p.puede_reanudar, 1)  AS perm_puede_reanudar,
         ISNULL(p.puede_reasignar, 0) AS perm_puede_reasignar,
         ISNULL(p.puede_resolver, 1)  AS perm_puede_resolver
    FROM dbo.Usuarios u
    INNER JOIN dbo.Roles r ON r.id_rol = u.id_rol
    INNER JOIN dbo.Departamentos d ON d.id_departamento = u.id_departamento
    LEFT JOIN dbo.Empleados e ON e.id_empleado = u.id_empleado
    LEFT JOIN dbo.UsuarioPermisos p ON p.id_usuario = u.id_usuario
`;

function mapUser(row: UserRow): UserListItem {
  const {
    perm_puede_pausar,
    perm_puede_reanudar,
    perm_puede_reasignar,
    perm_puede_resolver,
    ...rest
  } = row;
  return {
    ...rest,
    permisos: {
      puede_pausar: Boolean(perm_puede_pausar),
      puede_reanudar: Boolean(perm_puede_reanudar),
      puede_reasignar: Boolean(perm_puede_reasignar),
      puede_resolver: Boolean(perm_puede_resolver),
    },
  };
}

/** Crea o actualiza los permisos operativos de un usuario. */
async function upsertPermissions(
  idUsuario: number,
  permisos: UserPermissionsDto,
): Promise<void> {
  await query(
    `MERGE dbo.UsuarioPermisos AS target
     USING (SELECT @id_usuario AS id_usuario) AS source
        ON target.id_usuario = source.id_usuario
     WHEN MATCHED THEN UPDATE SET
        puede_pausar    = COALESCE(@puede_pausar, target.puede_pausar),
        puede_reanudar  = COALESCE(@puede_reanudar, target.puede_reanudar),
        puede_reasignar = COALESCE(@puede_reasignar, target.puede_reasignar),
        puede_resolver  = COALESCE(@puede_resolver, target.puede_resolver),
        fecha_actualizacion = SYSDATETIME()
     WHEN NOT MATCHED THEN INSERT
        (id_usuario, puede_pausar, puede_reanudar, puede_reasignar, puede_resolver)
        VALUES (@id_usuario, ISNULL(@puede_pausar, 1), ISNULL(@puede_reanudar, 1),
                ISNULL(@puede_reasignar, 0), ISNULL(@puede_resolver, 1));`,
    {
      id_usuario: idUsuario,
      puede_pausar: permisos.puede_pausar ?? null,
      puede_reanudar: permisos.puede_reanudar ?? null,
      puede_reasignar: permisos.puede_reasignar ?? null,
      puede_resolver: permisos.puede_resolver ?? null,
    },
  );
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

export interface RoleItem {
  id_rol: number;
  nombre_rol: Role;
  descripcion: string | null;
}

/** Catalogo de roles para el formulario de administracion de usuarios. */
export async function listRoles(): Promise<RoleItem[]> {
  return query<RoleItem>(
    'SELECT id_rol, nombre_rol, descripcion FROM dbo.Roles ORDER BY id_rol',
  );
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
      WHERE r.nombre_rol = N'TECNICO_IT'
        AND u.activo = 1
        AND e.es_personal_it = 1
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

interface EmployeeLink {
  nombre: string;
  correo: string | null;
  telefono: string | null;
}

/** Valida el empleado origen y aplica la regla de distincion del equipo de IT. */
async function resolveEmployeeLink(
  idEmpleado: number | null | undefined,
  idRol: number | null | undefined,
): Promise<EmployeeLink | null> {
  if (idEmpleado == null) return null;

  // El DTO envia el rol como ID numerico (FK), no como nombre. Consultamos el
  // catalogo para aplicar correctamente la regla del equipo de IT.
  let nombreRol: string | null = null;
  if (idRol != null) {
    const rol = await queryOne<{ nombre_rol: string }>(
      'SELECT nombre_rol FROM dbo.Roles WHERE id_rol = @id_rol',
      { id_rol: idRol },
    );
    nombreRol = rol?.nombre_rol ?? null;
  }

  const employee = await queryOne<{
    nombre: string;
    correo: string | null;
    telefono: string | null;
    activo: boolean;
    es_personal_it: boolean;
  }>(
    `SELECT nombre, correo, telefono, activo, es_personal_it
       FROM dbo.Empleados WHERE id_empleado = @id_empleado`,
    { id_empleado: idEmpleado },
  );
  if (!employee) throw ApiError.badRequest('El empleado indicado no existe');
  if (!employee.activo) throw ApiError.conflict('El empleado indicado esta inactivo');
  const rolesSinIt = [ROLES.SOLICITANTE, ROLES.AUDITOR] as string[];
  if (!employee.es_personal_it && !rolesSinIt.includes(nombreRol ?? '')) {
    throw ApiError.badRequest('Solo el personal de IT puede tener un rol de IT y recibir tickets');
  }

  return {
    nombre: employee.nombre,
    correo: employee.correo,
    telefono: employee.telefono,
  };
}

export async function createUser(dto: CreateUserDto, actor: AuthUser): Promise<UserListItem> {
  await assertRoleExists(dto.id_rol);
  await assertDepartmentExists(dto.id_departamento);
  const employee = await resolveEmployeeLink(dto.id_empleado, dto.id_rol);

  const correo = employee?.correo ?? dto.correo ?? null;
  const duplicate = await queryOne<{ id_usuario: number }>(
    'SELECT id_usuario FROM dbo.Usuarios WHERE usuario = @usuario OR (@correo IS NOT NULL AND correo = @correo)',
    { usuario: dto.usuario, correo },
  );
  if (duplicate) throw ApiError.conflict('Ya existe un usuario con ese nombre de usuario o correo');

  const passwordHash = await bcrypt.hash(dto.password, 12);

  const inserted = await queryOne<{ id_usuario: number }>(
    `INSERT INTO dbo.Usuarios
       (id_rol, id_departamento, nombre_completo, usuario, password_hash, correo, telefono, activo, id_empleado)
     VALUES
       (@id_rol, @id_departamento, @nombre_completo, @usuario, @password_hash, @correo, @telefono, 1, @id_empleado);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS id_usuario;`,
    {
      id_rol: dto.id_rol,
      id_departamento: dto.id_departamento,
      nombre_completo: employee?.nombre ?? dto.nombre_completo,
      usuario: dto.usuario,
      password_hash: passwordHash,
      correo,
      telefono: employee?.telefono ?? dto.telefono ?? null,
      id_empleado: dto.id_empleado ?? null,
    },
  );

  const user = await getUserById(inserted!.id_usuario);
  if (dto.permisos) {
    await upsertPermissions(user.id_usuario, dto.permisos);
  }
  const creado = dto.permisos ? await getUserById(user.id_usuario) : user;
  await recordAudit({
    entidad: AUDIT_ENTITIES.USUARIO,
    registroId: creado.id_usuario,
    accion: AUDIT_ACTIONS.CREAR,
    actor,
    resumenDatos: { usuario_afectado: creado.usuario, registro: creado },
  });
  return creado;
}

export async function updateUser(
  idUsuario: number,
  dto: UpdateUserDto,
  actor: AuthUser,
): Promise<UserListItem> {
  const existing = await getUserById(idUsuario);

  if (dto.activo === false && idUsuario === actor.id_usuario) {
    throw ApiError.conflict('No puede desactivar su propio usuario');
  }

  if (dto.id_rol !== undefined) await assertRoleExists(dto.id_rol);
  if (dto.id_departamento !== undefined) await assertDepartmentExists(dto.id_departamento);

  const idEmpleadoFinal =
    dto.id_empleado !== undefined ? dto.id_empleado : existing.id_empleado;
  const idRolFinal = dto.id_rol ?? existing.id_rol;
  const employee =
    dto.id_empleado !== undefined || dto.id_rol !== undefined
      ? await resolveEmployeeLink(idEmpleadoFinal, idRolFinal)
      : null;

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

  if (dto.id_empleado !== undefined) {
    sets.push('id_empleado = @id_empleado');
    params.id_empleado = dto.id_empleado;
    if (employee) {
      sets.push('nombre_completo = @nombre_completo');
      params.nombre_completo = employee.nombre;
    }
  }
  if (dto.id_rol !== undefined) {
    sets.push('id_rol = @id_rol');
    params.id_rol = dto.id_rol;
  }
  if (dto.id_departamento !== undefined) {
    sets.push('id_departamento = @id_departamento');
    params.id_departamento = dto.id_departamento;
  }
  if (dto.nombre_completo !== undefined && dto.id_empleado === undefined) {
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

  if (sets.length === 0 && !dto.permisos) {
    throw ApiError.badRequest('No se recibieron cambios para aplicar');
  }

  if (sets.length > 0) {
    await query(`UPDATE dbo.Usuarios SET ${sets.join(', ')} WHERE id_usuario = @id_usuario`, params);
  }
  if (dto.permisos) {
    await upsertPermissions(idUsuario, dto.permisos);
  }

  const actualizado = await getUserById(idUsuario);
  const { password: _password, ...cambiosSeguros } = dto;

  const acciones: AuditAction[] = [];
  if (dto.id_rol !== undefined && dto.id_rol !== existing.id_rol) {
    acciones.push(AUDIT_ACTIONS.CAMBIAR_ROL);
  }
  if (dto.activo !== undefined && dto.activo !== existing.activo) {
    acciones.push(AUDIT_ACTIONS.CAMBIAR_ESTADO);
  }
  // Evento explicito e independiente: el administrador asigno una contrasena.
  if (dto.password) acciones.push(AUDIT_ACTIONS.CAMBIAR_CONTRASENA);
  if (dto.permisos) acciones.push(AUDIT_ACTIONS.CAMBIAR_PERMISOS);
  if (acciones.length === 0) acciones.push(AUDIT_ACTIONS.ACTUALIZAR);

  for (const accion of acciones) {
    await recordAudit({
      entidad: AUDIT_ENTITIES.USUARIO,
      registroId: idUsuario,
      accion,
      actor,
      resumenDatos: {
        usuario_afectado: actualizado.usuario,
        anterior: existing,
        actualizado,
        cambios: cambiosSeguros,
        ...(dto.password
          ? { detalle_contrasena: 'Contrasena asignada por el administrador' }
          : {}),
      },
    });
  }

  return actualizado;
}
