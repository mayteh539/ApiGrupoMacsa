import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/environment';
import { logger } from '../shared/logger';
import type { AuthUser } from '../types/express';
import type { Role } from '../constants/roles.constant';

let io: Server | null = null;

interface SocketTokenPayload extends jwt.JwtPayload {
  usuario: string;
  nombre_completo: string;
  rol: Role;
  id_departamento: number;
}

function resolveCorsOrigin(): boolean | string[] {
  if (env.CORS_ORIGINS.trim() === '*') return true;
  return env.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean);
}

export function initSocketServer(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: resolveCorsOrigin(),
      methods: ['GET', 'POST'],
    },
  });

  io.use((socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ??
        (socket.handshake.query?.token as string | undefined);

      if (!token) return next(new Error('Token de acceso requerido'));

      const payload = jwt.verify(token, env.JWT_SECRET) as SocketTokenPayload;
      if (!payload.sub) return next(new Error('Token invalido'));

      const user: AuthUser = {
        id_usuario: Number(payload.sub),
        usuario: payload.usuario,
        nombre_completo: payload.nombre_completo,
        rol: payload.rol,
        id_departamento: payload.id_departamento,
      };

      socket.data.user = user;
      return next();
    } catch {
      return next(new Error('Token invalido o expirado'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as AuthUser;
    socket.join(`user:${user.id_usuario}`);
    socket.join(`role:${user.rol}`);

    logger.info({ id_usuario: user.id_usuario, rol: user.rol }, 'Socket conectado');
    socket.emit('socket:conectado', {
      id_usuario: user.id_usuario,
      rol: user.rol,
      nombre_completo: user.nombre_completo,
    });

    socket.on('disconnect', () => {
      logger.info({ id_usuario: user.id_usuario }, 'Socket desconectado');
    });
  });

  return io;
}

export function getIO(): Server | null {
  return io;
}

export async function closeSocketServer(): Promise<void> {
  if (!io) return;
  await new Promise<void>((resolve) => io?.close(() => resolve()));
  io = null;
}
