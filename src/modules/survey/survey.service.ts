import { queryOne, txQuery, withTransaction } from '../../config/database';
import { ROLES } from '../../constants/roles.constant';
import { ApiError } from '../../shared/errors';
import { emitTicketUpdated } from '../../sockets/ticket.events';
import type { AuthUser } from '../../types/express';
import { recordKardex } from '../tickets/kardex.service';
import { getTicketDetail } from '../tickets/tickets.service';
import type { CreateSurveyDto } from './survey.dto';

export interface Survey {
  id_encuesta: number;
  id_ticket: number;
  id_usuario_evaluador: number;
  evaluador: string;
  soluciono_problema: boolean;
  nivel_satisfaccion: number;
  comentarios: string | null;
  fecha_respuesta: string;
}

interface SurveyRow {
  id_encuesta: number;
  id_ticket: number;
  id_usuario_evaluador: number;
  soluciono_problema: boolean;
  nivel_satisfaccion: number;
  comentarios: string | null;
  fecha_respuesta: string;
  evaluador: string;
}

const SURVEY_SELECT = `
  SELECT e.id_encuesta, e.id_ticket, e.id_usuario_evaluador, e.soluciono_problema,
         e.nivel_satisfaccion, e.comentarios, e.fecha_respuesta,
         u.nombre_completo AS evaluador
    FROM dbo.EncuestasFinalizacion e
    INNER JOIN dbo.Usuarios u ON u.id_usuario = e.id_usuario_evaluador
`;

export async function getSurvey(idTicket: number): Promise<Survey | null> {
  return queryOne<SurveyRow>(`${SURVEY_SELECT} WHERE e.id_ticket = @id_ticket`, {
    id_ticket: idTicket,
  });
}

export async function submitSurvey(
  user: AuthUser,
  idTicket: number,
  dto: CreateSurveyDto,
): Promise<Survey> {
  const ticket = await queryOne<{
    id_ticket: number;
    id_solicitante: number;
    estado: string;
    codigo_ticket: string | null;
  }>(
    'SELECT id_ticket, id_solicitante, estado, codigo_ticket FROM dbo.Tickets WHERE id_ticket = @id_ticket',
    { id_ticket: idTicket },
  );

  if (!ticket) throw ApiError.notFound('Ticket no encontrado');

  if (user.rol !== ROLES.SOLICITANTE || ticket.id_solicitante !== user.id_usuario) {
    throw ApiError.forbidden('Solo el solicitante del ticket puede responder la encuesta');
  }

  if (ticket.estado !== 'RESUELTO') {
    throw ApiError.conflict('La encuesta solo se puede responder cuando el ticket esta RESUELTO');
  }

  const existing = await queryOne<{ id_encuesta: number }>(
    'SELECT id_encuesta FROM dbo.EncuestasFinalizacion WHERE id_ticket = @id_ticket',
    { id_ticket: idTicket },
  );
  if (existing) throw ApiError.conflict('La encuesta de este ticket ya fue registrada');

  await withTransaction(async (transaction) => {
    await txQuery(
      transaction,
      `INSERT INTO dbo.EncuestasFinalizacion
         (id_ticket, id_usuario_evaluador, soluciono_problema, nivel_satisfaccion, comentarios)
       VALUES
         (@id_ticket, @id_usuario_evaluador, @soluciono_problema, @nivel_satisfaccion, @comentarios)`,
      {
        id_ticket: idTicket,
        id_usuario_evaluador: user.id_usuario,
        soluciono_problema: dto.soluciono_problema,
        nivel_satisfaccion: dto.nivel_satisfaccion,
        comentarios: dto.comentarios ?? null,
      },
    );

    await txQuery(
      transaction,
      `UPDATE dbo.Tickets
          SET estado = N'CERRADO',
              fecha_cierre = SYSDATETIME(),
              fecha_actualizacion = SYSDATETIME()
        WHERE id_ticket = @id_ticket`,
      { id_ticket: idTicket },
    );

    await recordKardex(transaction, {
      id_ticket: idTicket,
      id_usuario_accion: user.id_usuario,
      estado_anterior: 'RESUELTO',
      estado_nuevo: 'CERRADO',
      accion: 'ENCUESTA',
      observacion: `Encuesta respondida: ${dto.soluciono_problema ? 'problema solucionado' : 'problema no solucionado'}, satisfaccion ${dto.nivel_satisfaccion}/5`,
    });
  });

  const survey = await getSurvey(idTicket);
  if (!survey) throw ApiError.notFound('No se pudo registrar la encuesta');

  const detail = await getTicketDetail(user, idTicket);
  emitTicketUpdated({
    id_ticket: detail.ticket.id_ticket,
    codigo_ticket: detail.ticket.codigo_ticket,
    asunto: detail.ticket.asunto,
    estado: detail.ticket.estado,
    prioridad: detail.ticket.prioridad,
    id_solicitante: detail.ticket.id_solicitante,
    id_tecnico_asignado: detail.ticket.id_tecnico_asignado,
    solicitante: detail.ticket.solicitante,
    tecnico: detail.ticket.tecnico,
    mensaje: 'Encuesta registrada, ticket cerrado',
  });

  return survey;
}
