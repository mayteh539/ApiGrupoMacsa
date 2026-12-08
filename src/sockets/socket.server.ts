import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/environment';
import { getSessionUser, passwordSignature } from '../modules/auth/auth.service';
import { logger } from '../shared/logger';
import type { AuthUser } from '../types/express';

let io: Server | null = null;

interface SocketTokenPayload extends jwt.JwtPayload {
  pwd_sig: string;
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

  // Mismas reglas que el middleware HTTP: ademas de la firma JWT se valida el
  // estado actual en SQL Server, de modo que un token anterior a un cambio de
  // contrasena, rol o estado no pueda abrir un canal Socket.io.
  io.use(async (socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ??
        (socket.handshake.query?.token as string | undefined);

      if (!token) return next(new Error('Token de acceso requerido'));

      const payload = jwt.verify(token, env.JWT_SECRET) as SocketTokenPayload;
      if (!payload.sub || !payload.pwd_sig) {
        return next(new Error('Token invalido'));
      }

      const session = await getSessionUser(Number(payload.sub));
      if (!session) return next(new Error('Usuario no encontrado'));
      if (!session.activo) return next(new Error('El usuario esta inactivo'));
      if (payload.pwd_sig !== passwordSignature(session.password_hash)) {
        return next(new Error('La sesion ya no es valida'));
      }

      const user: AuthUser = {
        id_usuario: session.id_usuario,
        usuario: session.usuario,
        nombre_completo: session.nombre_completo,
        rol: session.rol,
        id_departamento: session.id_departamento,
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
