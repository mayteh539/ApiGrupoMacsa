import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/environment';
import type { Role } from '../constants/roles.constant';
import { getSessionUser, passwordSignature } from '../modules/auth/auth.service';
import { ApiError } from '../shared/errors';
import type { AuthUser } from '../types/express';

interface TokenPayload extends jwt.JwtPayload {
  usuario: string;
  nombre_completo: string;
  rol: Role;
  id_departamento: number;
  pwd_sig: string;
}

/**
 * Ademas de verificar la firma JWT, comprueba el estado actual en SQL Server.
 * Asi una contrasena cambiada, un rol modificado o una baja invalidan de
 * inmediato las sesiones abiertas con el token anterior.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;

  if (!header?.startsWith('Bearer ')) {
    return next(ApiError.unauthorized('Token de acceso requerido'));
  }

  const token = header.slice(7).trim();

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as TokenPayload;

    if (!payload.sub || !payload.pwd_sig) {
      return next(ApiError.unauthorized('Token invalido'));
    }

    const session = await getSessionUser(Number(payload.sub));
    if (!session) return next(ApiError.unauthorized('Usuario no encontrado'));
    if (!session.activo) return next(ApiError.forbidden('El usuario esta inactivo'));
    if (payload.pwd_sig !== passwordSignature(session.password_hash)) {
      return next(
        ApiError.unauthorized('La sesion ya no es valida. Inicie sesion nuevamente'),
      );
    }

    req.user = {
      id_usuario: session.id_usuario,
      usuario: session.usuario,
      nombre_completo: session.nombre_completo,
      rol: session.rol,
      id_departamento: session.id_departamento,
    };

    return next();
  } catch {
    return next(ApiError.unauthorized('Token invalido o expirado'));
  }
};

export function authorize(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.rol)) {
      return next(ApiError.forbidden('Su rol no tiene permisos para esta accion'));
    }
    return next();
  };
}

export function buildAuthUser(user: {
  id_usuario: number;
  usuario: string;
  nombre_completo: string;
  rol: Role;
  id_departamento: number;
}): AuthUser {
  return {
    id_usuario: user.id_usuario,
    usuario: user.usuario,
    nombre_completo: user.nombre_completo,
    rol: user.rol,
    id_departamento: user.id_departamento,
  };
}
