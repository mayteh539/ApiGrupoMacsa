import { query, queryOne } from '../../config/database';

export interface DashboardSummary {
  total_tickets: number;
  abiertos: number;
  asignados: number;
  en_proceso: number;
  resueltos: number;
  cerrados: number;
  cancelados: number;
  creados_hoy: number;
  creados_semana: number;
  creados_mes: number;
  promedio_minutos_resolucion: number | null;
  promedio_satisfaccion: number | null;
  total_encuestas: number;
  pendientes_encuesta: number;
}

export async function getDashboard(): Promise<DashboardSummary> {
  const row = await queryOne<Record<keyof DashboardSummary, number | null>>(
    `SELECT
        (SELECT COUNT(*) FROM dbo.Tickets) AS total_tickets,
        (SELECT COUNT(*) FROM dbo.Tickets WHERE estado = N'ABIERTO')    AS abiertos,
        (SELECT COUNT(*) FROM dbo.Tickets WHERE estado = N'ASIGNADO')   AS asignados,
        (SELECT COUNT(*) FROM dbo.Tickets WHERE estado = N'EN_PROCESO') AS en_proceso,
        (SELECT COUNT(*) FROM dbo.Tickets WHERE estado = N'RESUELTO')   AS resueltos,
        (SELECT COUNT(*) FROM dbo.Tickets WHERE estado = N'CERRADO')    AS cerrados,
        (SELECT COUNT(*) FROM dbo.Tickets WHERE estado = N'CANCELADO')  AS cancelados,
        (SELECT COUNT(*) FROM dbo.Tickets
          WHERE CAST(fecha_creacion AS DATE) = CAST(SYSDATETIME() AS DATE)) AS creados_hoy,
        (SELECT COUNT(*) FROM dbo.Tickets
          WHERE fecha_creacion >= DATEADD(DAY, -7, SYSDATETIME())) AS creados_semana,
        (SELECT COUNT(*) FROM dbo.Tickets
          WHERE fecha_creacion >= DATEADD(DAY, -30, SYSDATETIME())) AS creados_mes,
        (SELECT AVG(CAST(DATEDIFF(MINUTE, fecha_creacion, fecha_resolucion) AS DECIMAL(12,2)))
           FROM dbo.Tickets WHERE fecha_resolucion IS NOT NULL) AS promedio_minutos_resolucion,
        (SELECT AVG(CAST(nivel_satisfaccion AS DECIMAL(4,2)))
           FROM dbo.EncuestasFinalizacion) AS promedio_satisfaccion,
        (SELECT COUNT(*) FROM dbo.EncuestasFinalizacion) AS total_encuestas,
        (SELECT COUNT(*) FROM dbo.Tickets t
          WHERE t.estado = N'RESUELTO'
            AND NOT EXISTS (SELECT 1 FROM dbo.EncuestasFinalizacion e WHERE e.id_ticket = t.id_ticket))
          AS pendientes_encuesta`,
  );

  return {
    total_tickets: row?.total_tickets ?? 0,
    abiertos: row?.abiertos ?? 0,
    asignados: row?.asignados ?? 0,
    en_proceso: row?.en_proceso ?? 0,
    resueltos: row?.resueltos ?? 0,
    cerrados: row?.cerrados ?? 0,
    cancelados: row?.cancelados ?? 0,
    creados_hoy: row?.creados_hoy ?? 0,
    creados_semana: row?.creados_semana ?? 0,
    creados_mes: row?.creados_mes ?? 0,
    promedio_minutos_resolucion: row?.promedio_minutos_resolucion ?? null,
    promedio_satisfaccion: row?.promedio_satisfaccion ?? null,
    total_encuestas: row?.total_encuestas ?? 0,
    pendientes_encuesta: row?.pendientes_encuesta ?? 0,
  };
}

export interface CountByKey {
  clave: string;
  total: number;
}

export async function getTicketsByStatus(): Promise<CountByKey[]> {
  return query<CountByKey>(
    `SELECT estado AS clave, COUNT(*) AS total
       FROM dbo.Tickets
      GROUP BY estado
      ORDER BY total DESC`,
  );
}

export async function getTicketsByPriority(): Promise<CountByKey[]> {
  return query<CountByKey>(
    `SELECT prioridad AS clave, COUNT(*) AS total
       FROM dbo.Tickets
      GROUP BY prioridad
      ORDER BY total DESC`,
  );
}

export async function getTicketsByCategory(): Promise<CountByKey[]> {
  return query<CountByKey>(
    `SELECT c.nombre_categoria AS clave, COUNT(*) AS total
       FROM dbo.Tickets t
       INNER JOIN dbo.CategoriasProblema c ON c.id_categoria = t.id_categoria
      GROUP BY c.nombre_categoria
      ORDER BY total DESC`,
  );
}

export async function getTicketsByDepartment(): Promise<CountByKey[]> {
  return query<CountByKey>(
    `SELECT d.nombre_departamento AS clave, COUNT(*) AS total
       FROM dbo.Tickets t
       INNER JOIN dbo.Equipos e       ON e.id_equipo = t.id_equipo
       INNER JOIN dbo.Departamentos d ON d.id_departamento = e.id_departamento
      GROUP BY d.nombre_departamento
      ORDER BY total DESC`,
  );
}

export interface TopEquipment {
  id_equipo: number;
  codigo_activo: string;
  nombre_equipo: string;
  categoria: string;
  nombre_departamento: string;
  total_tickets: number;
  abiertos: number;
  cerrados: number;
}

export async function getTopEquipment(limit = 10): Promise<TopEquipment[]> {
  return query<TopEquipment>(
    `SELECT TOP (@limit) id_equipo, codigo_activo, nombre_equipo, categoria,
            nombre_departamento, total_tickets, abiertos, cerrados
       FROM dbo.vw_TopEquiposFallas
      ORDER BY total_tickets DESC, nombre_equipo`,
    { limit },
  );
}

export interface TopRequester {
  id_usuario: number;
  nombre_completo: string;
  usuario: string;
  nombre_departamento: string;
  total_tickets: number;
  abiertos: number;
}

export async function getTopRequesters(limit = 10): Promise<TopRequester[]> {
  return query<TopRequester>(
    `SELECT TOP (@limit) id_usuario, nombre_completo, usuario, nombre_departamento,
            total_tickets, abiertos
       FROM dbo.vw_TopSolicitantes
      ORDER BY total_tickets DESC, nombre_completo`,
    { limit },
  );
}

export interface ResolutionTime {
  id_tecnico_asignado: number;
  tecnico: string;
  nombre_categoria: string;
  resueltos: number;
  promedio_minutos: number | null;
}

export async function getResolutionTimes(): Promise<ResolutionTime[]> {
  return query<ResolutionTime>(
    `SELECT id_tecnico_asignado, tecnico, nombre_categoria, resueltos, promedio_minutos
       FROM dbo.vw_TiemposResolucion
      ORDER BY promedio_minutos DESC`,
  );
}

export interface SatisfactionSummary {
  total_encuestas: number;
  promedio_satisfaccion: number | null;
  solucionados: number;
  no_solucionados: number;
}

export async function getSatisfactionSummary(): Promise<SatisfactionSummary> {
  const row = await queryOne<Record<keyof SatisfactionSummary, number | null>>(
    `SELECT total_encuestas, promedio_satisfaccion, solucionados, no_solucionados
       FROM dbo.vw_SatisfaccionResumen`,
  );

  return {
    total_encuestas: row?.total_encuestas ?? 0,
    promedio_satisfaccion: row?.promedio_satisfaccion ?? null,
    solucionados: row?.solucionados ?? 0,
    no_solucionados: row?.no_solucionados ?? 0,
  };
}

export async function getSatisfactionDistribution(): Promise<
  Array<{ nivel_satisfaccion: number; total: number }>
> {
  return query<{ nivel_satisfaccion: number; total: number }>(
    `SELECT nivel_satisfaccion, COUNT(*) AS total
       FROM dbo.EncuestasFinalizacion
      GROUP BY nivel_satisfaccion
      ORDER BY nivel_satisfaccion`,
  );
}

export interface TrendPoint {
  dia: string;
  total: number;
  atendidos: number;
}

export async function getTrend(days = 30): Promise<TrendPoint[]> {
  return query<TrendPoint>(
    `SELECT CAST(fecha_creacion AS DATE) AS dia,
            COUNT(*) AS total,
            SUM(CASE WHEN estado IN (N'RESUELTO', N'CERRADO') THEN 1 ELSE 0 END) AS atendidos
       FROM dbo.Tickets
      WHERE fecha_creacion >= DATEADD(DAY, -@dias, CAST(SYSDATETIME() AS DATE))
      GROUP BY CAST(fecha_creacion AS DATE)
      ORDER BY dia`,
    { dias: days },
  );
}
