import type { Role } from '../constants/roles.constant';

export interface AuthUser {
  id_usuario: number;
  usuario: string;
  nombre_completo: string;
  rol: Role;
  id_departamento: number;
}

export interface ValidatedRequest {
  body: unknown;
  query: unknown;
  params: unknown;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      validated: ValidatedRequest;
    }
  }
}

export {};
