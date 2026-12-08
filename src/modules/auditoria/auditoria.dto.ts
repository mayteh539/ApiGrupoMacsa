import { z } from 'zod';
import { ROLES } from '../../constants/roles.constant';
import { AUDIT_ACTIONS, AUDIT_ENTITIES } from './auditoria.constants';

const fechaSchema = z
  .string()
  .trim()
  .regex(
    /^\d{4}-\d{2}-\d{2}(?:[T ].*)?$/,
    'Use el formato YYYY-MM-DD o una fecha ISO 8601',
  );

export const listAuditQuerySchema = z.object({
  desde: fechaSchema.optional(),
  hasta: fechaSchema.optional(),
  rol: z.nativeEnum(ROLES).optional(),
  id_usuario_actor: z.coerce.number().int().positive().optional(),
  entidad: z.nativeEnum(AUDIT_ENTITIES).optional(),
  accion: z.nativeEnum(AUDIT_ACTIONS).optional(),
  solo_eliminaciones: z.enum(['true', 'false']).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

export type ListAuditQuery = z.infer<typeof listAuditQuerySchema>;
