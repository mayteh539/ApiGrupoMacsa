import bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../../config/environment';
import { query, queryOne } from '../../config/database';
import { ROLES, type Role } from '../../constants/roles.constant';
import { ApiError } from '../../shared/errors';
import type { AuthUser } from '../../types/express';
import { AUDIT_ACTIONS, AUDIT_ENTITIES } from '../auditoria/auditoria.constants';
import { recordAudit } from '../auditoria/auditoria.service';

export interface UserProfile {
  id_usuario: number;
  nombre_completo: string;
  usuario: string;
  correo: string | null;
  telefono: string | null;
  activo: boolean;
  rol: Role;
  id_rol: number;
  id_departamento: number;
  departamento: string;
  fecha_creacion: string;
  ultimo_acceso: string | null;
}

interface UserRow {
  id_usuario: number;
  id_rol: number;
  id_departamento: number;
  nombre_completo: string;
  usuario: string;
  password_hash: string;
  correo: string | null;
  telefono: string | null;
  activo: boolean;
  fecha_creacion: string;
  ultimo_acceso: string | null;
  rol: Role;
  departamento: string;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

const USER_SELECT = `
  SELECT u.id_usuario, u.id_rol, u.id_departamento, u.nombre_completo, u.usuario,
         u.password_hash, u.correo, u.telefono, u.activo, u.fecha_creacion, u.ultimo_acceso,
         r.nombre_rol AS rol, d.nombre_departamento AS departamento
    FROM dbo.Usuarios u
    INNER JOIN dbo.Roles r ON r.id_rol = u.id_rol
    INNER JOIN dbo.Departamentos d ON d.id_departamento = u.id_departamento
`;

function toProfile(row: UserRow): UserProfile {
  return {
    id_usuario: row.id_usuario,
    nombre_completo: row.nombre_completo,
    usuario: row.usuario,
    correo: row.correo,
    telefono: row.telefono,
    activo: row.activo,
    rol: row.rol,
    id_rol: row.id_rol,
    id_departamento: row.id_departamento,
    departamento: row.departamento,
    fecha_creacion: row.fecha_creacion,
    ultimo_acceso: row.ultimo_acceso,
  };
}

/** Huella del hash guardado: permite invalidar tokens al cambiar contrasena. */
export function passwordSignature(passwordHash: string): string {
  return createHash('sha256').update(passwordHash).digest('hex').slice(0, 32);
}

function signToken(row: UserRow): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };

  return jwt.sign(
    {
      usuario: row.usuario,
      nombre_completo: row.nombre_completo,
      rol: row.rol,
      id_departamento: row.id_departamento,
      pwd_sig: passwordSignature(row.password_hash),
    },
    env.JWT_SECRET,
    { subject: String(row.id_usuario), ...options },
  );
}

export interface SessionUser extends AuthUser {
  activo: boolean;
  password_hash: string;
}

/** Estado actual del usuario para validar el token en cada peticion. */
export async function getSessionUser(idUsuario: number): Promise<SessionUser | null> {
  const row = await queryOne<{
    id_usuario: number;
    usuario: string;
    nombre_completo: string;
    rol: string;
    id_departamento: number;
    activo: boolean;
    password_hash: string;
  }>(
    `SELECT u.id_usuario, u.usuario, u.nombre_completo, u.id_departamento,
            u.activo, u.password_hash, r.nombre_rol AS rol
       FROM dbo.Usuarios u
      INNER JOIN dbo.Roles r ON r.id_rol = u.id_rol
      WHERE u.id_usuario = @id_usuario`,
    { id_usuario: idUsuario },
  );

  if (!row) return null;
  return {
    id_usuario: row.id_usuario,
    usuario: row.usuario,
    nombre_completo: row.nombre_completo,
    rol: row.rol as Role,
    id_departamento: row.id_departamento,
    activo: row.activo,
    password_hash: row.password_hash,
  };
}

export async function login(usuario: string, password: string): Promise<AuthResponse> {
  const row = await queryOne<UserRow>(
    `${USER_SELECT} WHERE u.usuario = @usuario`,
    { usuario },
  );

  if (!row) throw ApiError.unauthorized('Usuario o contrasena incorrectos');
  if (!row.activo) throw ApiError.forbidden('El usuario esta inactivo');

  const passwordMatches = await bcrypt.compare(password, row.password_hash);
  if (!passwordMatches) throw ApiError.unauthorized('Usuario o contrasena incorrectos');

  await query(
    'UPDATE dbo.Usuarios SET ultimo_acceso = SYSDATETIME() WHERE id_usuario = @id_usuario',
    { id_usuario: row.id_usuario },
  );

  await recordAudit({
    entidad: AUDIT_ENTITIES.USUARIO,
    registroId: row.id_usuario,
    accion: AUDIT_ACTIONS.INICIAR_SESION,
    actor: {
      id_usuario: row.id_usuario,
      usuario: row.usuario,
      nombre_completo: row.nombre_completo,
      rol: row.rol,
      id_departamento: row.id_departamento,
    },
    resumenDatos: {
      usuario: row.usuario,
      nombre_completo: row.nombre_completo,
      rol: row.rol,
      departamento: row.departamento,
    },
  });

  return { token: signToken(row), user: toProfile(row) };
}

export interface LoginHistoryItem {
  id_auditoria: number;
  fecha_evento: string;
  rol_actor: string | null;
}

/**
 * La bitacora ya registra INICIAR_SESION en AuditoriaAcciones. Se reutiliza
 * esa fuente para mostrar al usuario sus accesos recientes sin duplicar datos.
 * La fecha se devuelve en hora local de Honduras sin sufijo Z, igual que la
 * vista de auditoria, para evitar dobles conversiones en el cliente.
 */
export async function getLoginHistory(
  idUsuario: number,
  limit = 10,
): Promise<LoginHistoryItem[]> {
  const rows = await query<{
    id_auditoria: number;
    fecha_evento: unknown;
    rol_actor: string | null;
  }>(
    `SELECT TOP (@limit) id_auditoria, fecha_evento, rol_actor
       FROM dbo.AuditoriaAcciones
      WHERE id_usuario_actor = @id_usuario
        AND accion = N'INICIAR_SESION'
      ORDER BY fecha_evento DESC, id_auditoria DESC`,
    { id_usuario: idUsuario, limit },
  );

  return rows.map((row) => ({
    id_auditoria: row.id_auditoria,
    fecha_evento: serializarFechaLocal(row.fecha_evento),
    rol_actor: row.rol_actor,
  }));
}

function serializarFechaLocal(value: unknown): string {
  if (!(value instanceof Date)) return String(value ?? '');
  const dos = (numero: number) => String(numero).padStart(2, '0');
  return (
    `${value.getUTCFullYear()}-${dos(value.getUTCMonth() + 1)}-${dos(value.getUTCDate())}` +
    `T${dos(value.getUTCHours())}:${dos(value.getUTCMinutes())}:${dos(value.getUTCSeconds())}`
  );
}

export async function getMe(idUsuario: number): Promise<UserProfile> {
  const row = await queryOne<UserRow>(
    `${USER_SELECT} WHERE u.id_usuario = @id_usuario`,
    { id_usuario: idUsuario },
  );

  if (!row) throw ApiError.notFound('Usuario no encontrado');
  return toProfile(row);
}

/** Actualiza el nombre completo mostrado en el perfil del usuario. */
export async function updateProfile(
  idUsuario: number,
  nombreCompleto: string,
  actor: AuthUser,
): Promise<UserProfile> {
  const actual = await getMe(idUsuario);

  // La cuenta administradora siempre se muestra con su nombre institucional.
  if (actual.rol === ROLES.ADMIN_IT) {
    return actual;
  }

  await query(
    'UPDATE dbo.Usuarios SET nombre_completo = @nombre_completo WHERE id_usuario = @id_usuario',
    { nombre_completo: nombreCompleto, id_usuario: idUsuario },
  );
  await recordAudit({
    entidad: AUDIT_ENTITIES.USUARIO,
    registroId: idUsuario,
    accion: AUDIT_ACTIONS.ACTUALIZAR_PERFIL,
    actor,
    resumenDatos: {
      nombre_anterior: actual.nombre_completo,
      nombre_nuevo: nombreCompleto,
    },
  });
  return getMe(idUsuario);
}

export async function recordLogout(actor: AuthUser): Promise<void> {
  await recordAudit({
    entidad: AUDIT_ENTITIES.SESION,
    registroId: actor.id_usuario,
    accion: AUDIT_ACTIONS.CERRAR_SESION,
    actor,
    resumenDatos: {
      usuario: actor.usuario,
      nombre_completo: actor.nombre_completo,
      rol: actor.rol,
    },
  });
}

export async function changePassword(
  idUsuario: number,
  currentPassword: string,
  newPassword: string,
  actor: AuthUser,
): Promise<void> {
  const row = await queryOne<{ password_hash: string }>(
    'SELECT password_hash FROM dbo.Usuarios WHERE id_usuario = @id_usuario',
    { id_usuario: idUsuario },
  );

  if (!row) throw ApiError.notFound('Usuario no encontrado');

  const matches = await bcrypt.compare(currentPassword, row.password_hash);
  if (!matches) throw ApiError.badRequest('La contrasena actual no es correcta');

  const newHash = await bcrypt.hash(newPassword, 12);
  await query(
    'UPDATE dbo.Usuarios SET password_hash = @password_hash WHERE id_usuario = @id_usuario',
    { password_hash: newHash, id_usuario: idUsuario },
  );
  await recordAudit({
    entidad: AUDIT_ENTITIES.USUARIO,
    registroId: idUsuario,
    accion: AUDIT_ACTIONS.CAMBIAR_CONTRASENA,
    actor,
    resumenDatos: {
      usuario: actor.usuario,
      detalle: 'Contrasena actualizada correctamente',
    },
  });
}
