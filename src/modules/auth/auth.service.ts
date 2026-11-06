import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../../config/environment';
import { query, queryOne } from '../../config/database';
import type { Role } from '../../constants/roles.constant';
import { ApiError } from '../../shared/errors';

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
    },
    env.JWT_SECRET,
    { subject: String(row.id_usuario), ...options },
  );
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

  return { token: signToken(row), user: toProfile(row) };
}

export async function getMe(idUsuario: number): Promise<UserProfile> {
  const row = await queryOne<UserRow>(
    `${USER_SELECT} WHERE u.id_usuario = @id_usuario`,
    { id_usuario: idUsuario },
  );

  if (!row) throw ApiError.notFound('Usuario no encontrado');
  return toProfile(row);
}

export async function changePassword(
  idUsuario: number,
  currentPassword: string,
  newPassword: string,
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
}
