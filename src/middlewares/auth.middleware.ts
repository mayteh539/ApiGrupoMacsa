import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/environment';
import type { Role } from '../constants/roles.constant';
import { ApiError } from '../shared/errors';
import type { AuthUser } from '../types/express';

interface TokenPayload extends jwt.JwtPayload {
  usuario: string;
  nombre_completo: string;
  rol: Role;
  id_departamento: number;
}

export const authenticate: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;

  if (!header?.startsWith('Bearer ')) {
    return next(ApiError.unauthorized('Token de acceso requerido'));
  }

  const token = header.slice(7).trim();

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as TokenPayload;

    if (!payload.sub) {
      return next(ApiError.unauthorized('Token invalido'));
    }

    req.user = {
      id_usuario: Number(payload.sub),
      usuario: payload.usuario,
      nombre_completo: payload.nombre_completo,
      rol: payload.rol,
      id_departamento: payload.id_departamento,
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
