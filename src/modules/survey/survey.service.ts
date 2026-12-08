import { queryOne, txQuery, withTransaction } from '../../config/database';
import { ROLES } from '../../constants/roles.constant';
import { removeUploadedFile, toPublicUploadPath } from '../../middlewares/upload.middleware';
import { ApiError } from '../../shared/errors';
import { emitTicketUpdated } from '../../sockets/ticket.events';
import type { AuthUser } from '../../types/express';
import { AUDIT_ACTIONS, AUDIT_ENTITIES } from '../auditoria/auditoria.constants';
import { recordAudit } from '../auditoria/auditoria.service';
import { recordKardex } from '../tickets/kardex.service';
import { buildFileUrl, getTicketDetail } from '../tickets/tickets.service';
import type { CreateSurveyDto } from './survey.dto';

export interface Survey {
  id_encuesta: number;
  id_ticket: number;
  id_usuario_evaluador: number;
  evaluador: string;
  soluciono_problema: boolean;
  nivel_satisfaccion: number;
  comentarios: string | null;
  categoria: string | null;
  ruta_foto: string | null;
  mime_foto: string | null;
  tamanio_foto: number | null;
  foto_url: string | null;
  fecha_respuesta: string;
}

type SurveyRow = Omit<Survey, 'foto_url'>;

const SURVEY_SELECT = `
  SELECT e.id_encuesta, e.id_ticket, e.id_usuario_evaluador, e.soluciono_problema,
         e.nivel_satisfaccion, e.comentarios, e.categoria,
         e.ruta_foto, e.mime_foto, e.tamanio_foto, e.fecha_respuesta,
         u.nombre_completo AS evaluador
    FROM dbo.EncuestasFinalizacion e
    INNER JOIN dbo.Usuarios u ON u.id_usuario = e.id_usuario_evaluador
`;

export async function getSurvey(idTicket: number): Promise<Survey | null> {
  const row = await queryOne<SurveyRow>(`${SURVEY_SELECT} WHERE e.id_ticket = @id_ticket`, {
    id_ticket: idTicket,
  });
  if (!row) return null;
  return {
    ...row,
    foto_url: row.ruta_foto ? buildFileUrl(row.ruta_foto) : null,
  };
}

export async function submitSurvey(
  user: AuthUser,
  idTicket: number,
  dto: CreateSurveyDto,
  file?: Express.Multer.File,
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

  if (!ticket) {
    removeUploadedFile(file?.path);
    throw ApiError.notFound('Ticket no encontrado');
  }

  if (user.rol !== ROLES.SOLICITANTE || ticket.id_solicitante !== user.id_usuario) {
    removeUploadedFile(file?.path);
    throw ApiError.forbidden('Solo el solicitante del ticket puede responder la encuesta');
  }

  if (!['RESUELTO', 'CERRADO'].includes(ticket.estado)) {
    removeUploadedFile(file?.path);
    throw ApiError.conflict(
      'La encuesta solo se puede responder cuando el ticket esta RESUELTO o CERRADO',
    );
  }

  const existing = await queryOne<{ id_encuesta: number }>(
    'SELECT id_encuesta FROM dbo.EncuestasFinalizacion WHERE id_ticket = @id_ticket',
    { id_ticket: idTicket },
  );
  if (existing) {
    removeUploadedFile(file?.path);
    throw ApiError.conflict('La encuesta de este ticket ya fue registrada');
  }

  try {
    await withTransaction(async (transaction) => {
      await txQuery(
        transaction,
        `INSERT INTO dbo.EncuestasFinalizacion
           (id_ticket, id_usuario_evaluador, soluciono_problema, nivel_satisfaccion, comentarios,
            categoria, ruta_foto, mime_foto, tamanio_foto)
         VALUES
           (@id_ticket, @id_usuario_evaluador, @soluciono_problema, @nivel_satisfaccion, @comentarios,
            @categoria, @ruta_foto, @mime_foto, @tamanio_foto)`,
        {
          id_ticket: idTicket,
          id_usuario_evaluador: user.id_usuario,
          soluciono_problema: dto.soluciono_problema,
          nivel_satisfaccion: dto.nivel_satisfaccion,
          comentarios: dto.comentarios ?? null,
          categoria: dto.categoria ?? null,
          ruta_foto: file ? toPublicUploadPath(file.path) : null,
          mime_foto: file?.mimetype ?? null,
          tamanio_foto: file?.size ?? null,
        },
      );

      await txQuery(
        transaction,
        `UPDATE dbo.Tickets
            SET estado = N'CERRADO',
                fecha_cierre = COALESCE(fecha_cierre, SYSDATETIME()),
                fecha_actualizacion = SYSDATETIME()
          WHERE id_ticket = @id_ticket`,
        { id_ticket: idTicket },
      );

      await recordKardex(transaction, {
        id_ticket: idTicket,
        id_usuario_accion: user.id_usuario,
        estado_anterior: ticket.estado,
        estado_nuevo: 'CERRADO',
        accion: 'ENCUESTA',
        observacion: `Encuesta respondida: ${dto.soluciono_problema ? 'problema solucionado' : 'problema no solucionado'}, satisfaccion ${dto.nivel_satisfaccion}/5`,
      });

      await recordAudit(
        {
          entidad: AUDIT_ENTITIES.ENCUESTA,
          registroId: idTicket,
          accion: AUDIT_ACTIONS.RESPONDER_ENCUESTA,
          actor: user,
          resumenDatos: {
            id_ticket: idTicket,
            folio: ticket.codigo_ticket,
            estado_anterior: ticket.estado,
            estado_nuevo: 'CERRADO',
            soluciono_problema: dto.soluciono_problema,
            nivel_satisfaccion: dto.nivel_satisfaccion,
            comentarios: dto.comentarios ?? null,
            categoria: dto.categoria ?? null,
            evidencia_foto: file?.originalname ?? null,
          },
        },
        transaction,
      );
    });
  } catch (error) {
    removeUploadedFile(file?.path);
    throw error;
  }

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
