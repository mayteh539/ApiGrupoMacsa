import type { Transaction } from 'mssql';
import { query, txQuery } from '../../config/database';

export interface KardexInput {
  id_ticket: number;
  id_usuario_accion: number;
  estado_anterior: string | null;
  estado_nuevo: string | null;
  accion: string;
  observacion: string | null;
}

export interface KardexEntry {
  id_historial: number;
  id_ticket: number;
  id_usuario_accion: number;
  usuario_accion: string;
  usuario_login: string;
  estado_anterior: string | null;
  estado_nuevo: string | null;
  accion: string;
  observacion: string | null;
  fecha_registro: string;
}

export async function recordKardex(
  transaction: Transaction,
  entry: KardexInput,
): Promise<void> {
  await txQuery(
    transaction,
    `INSERT INTO dbo.HistorialTickets
       (id_ticket, id_usuario_accion, estado_anterior, estado_nuevo, accion, observacion)
     VALUES
       (@id_ticket, @id_usuario_accion, @estado_anterior, @estado_nuevo, @accion, @observacion)`,
    {
      id_ticket: entry.id_ticket,
      id_usuario_accion: entry.id_usuario_accion,
      estado_anterior: entry.estado_anterior,
      estado_nuevo: entry.estado_nuevo,
      accion: entry.accion,
      observacion: entry.observacion,
    },
  );
}

export async function getKardex(idTicket: number): Promise<KardexEntry[]> {
  return query<KardexEntry>(
    `SELECT h.id_historial, h.id_ticket, h.id_usuario_accion,
            u.nombre_completo AS usuario_accion,
            u.usuario        AS usuario_login,
            h.estado_anterior, h.estado_nuevo, h.accion, h.observacion, h.fecha_registro
       FROM dbo.HistorialTickets h
       INNER JOIN dbo.Usuarios u ON u.id_usuario = h.id_usuario_accion
      WHERE h.id_ticket = @id_ticket
      ORDER BY h.fecha_registro ASC, h.id_historial ASC`,
    { id_ticket: idTicket },
  );
}
