/* ============================================================================
   DB_MACSA_TICKETS - Vistas para reporteria y dashboards
   ============================================================================ */

USE DB_MACSA_TICKETS;
GO

/* vw_TicketsDetalle tiene dos definiciones segun el estado del esquema.
   10_empleados.sql se ejecuta despues de este archivo y siempre recrea la
   version con trazabilidad; aqui se usa la misma definicion cuando las
   columnas ya existen (base actualizada) y la anterior cuando aun no existen
   (base nueva), para que db:setup no falle por columnas todavia no creadas. */
IF COL_LENGTH(N'dbo.Tickets', N'id_empleado') IS NOT NULL
   AND COL_LENGTH(N'dbo.Equipos', N'id_empleado_responsable') IS NOT NULL
   AND OBJECT_ID(N'dbo.Empleados', N'U') IS NOT NULL
BEGIN
    EXEC(N'CREATE OR ALTER VIEW dbo.vw_TicketsDetalle
AS
SELECT
    t.id_ticket,
    t.codigo_ticket,
    t.asunto,
    t.descripcion_problema,
    t.como_ocurrio,
    t.prioridad,
    t.estado,
    t.fecha_creacion,
    t.fecha_asignacion,
    t.fecha_resolucion,
    t.fecha_cierre,
    t.fecha_actualizacion,
    t.id_solicitante,
    sol.nombre_completo AS solicitante,
    sol.usuario         AS usuario_solicitante,
    sol.correo          AS correo_solicitante,
    t.id_tecnico_asignado,
    tec.nombre_completo AS tecnico,
    tec.usuario         AS usuario_tecnico,
    t.id_empleado,
    emp.nombre          AS empleado,
    emp.puesto          AS empleado_puesto,
    t.area_centro_costo,
    t.id_equipo,
    e.codigo_activo,
    e.nombre_equipo,
    e.categoria         AS categoria_equipo,
    e.marca,
    e.modelo,
    e.serie,
    e.id_empleado_responsable AS id_empleado_equipo,
    emp_resp.nombre     AS empleado_equipo,
    e.area_centro_costo_responsable AS area_centro_costo_equipo,
    t.id_categoria,
    c.nombre_categoria,
    d.id_departamento,
    d.nombre_departamento,
    enc.id_encuesta,
    enc.soluciono_problema,
    enc.nivel_satisfaccion,
    enc.comentarios     AS comentarios_encuesta,
    enc.fecha_respuesta,
    (SELECT COUNT(*) FROM dbo.TicketAdjuntos a WHERE a.id_ticket = t.id_ticket) AS total_adjuntos,
    CASE
        WHEN t.fecha_resolucion IS NOT NULL
        THEN DATEDIFF(MINUTE, t.fecha_creacion, t.fecha_resolucion)
    END AS minutos_resolucion
FROM dbo.Tickets t
INNER JOIN dbo.Usuarios sol              ON sol.id_usuario = t.id_solicitante
LEFT  JOIN dbo.Usuarios tec              ON tec.id_usuario = t.id_tecnico_asignado
LEFT  JOIN dbo.Empleados emp             ON emp.id_empleado = t.id_empleado
INNER JOIN dbo.Equipos e                 ON e.id_equipo = t.id_equipo
LEFT  JOIN dbo.Empleados emp_resp        ON emp_resp.id_empleado = e.id_empleado_responsable
INNER JOIN dbo.Departamentos d           ON d.id_departamento = e.id_departamento
INNER JOIN dbo.CategoriasProblema c      ON c.id_categoria = t.id_categoria
LEFT  JOIN dbo.EncuestasFinalizacion enc ON enc.id_ticket = t.id_ticket;');
END
ELSE
BEGIN
    EXEC(N'CREATE OR ALTER VIEW dbo.vw_TicketsDetalle
AS
SELECT
    t.id_ticket,
    t.codigo_ticket,
    t.asunto,
    t.descripcion_problema,
    t.como_ocurrio,
    t.prioridad,
    t.estado,
    t.fecha_creacion,
    t.fecha_asignacion,
    t.fecha_resolucion,
    t.fecha_cierre,
    t.fecha_actualizacion,
    t.id_solicitante,
    sol.nombre_completo AS solicitante,
    sol.usuario         AS usuario_solicitante,
    sol.correo          AS correo_solicitante,
    t.id_tecnico_asignado,
    tec.nombre_completo AS tecnico,
    tec.usuario         AS usuario_tecnico,
    t.id_equipo,
    e.codigo_activo,
    e.nombre_equipo,
    e.categoria         AS categoria_equipo,
    e.marca,
    e.modelo,
    e.serie,
    t.id_categoria,
    c.nombre_categoria,
    d.id_departamento,
    d.nombre_departamento,
    enc.id_encuesta,
    enc.soluciono_problema,
    enc.nivel_satisfaccion,
    enc.comentarios     AS comentarios_encuesta,
    enc.fecha_respuesta,
    (SELECT COUNT(*) FROM dbo.TicketAdjuntos a WHERE a.id_ticket = t.id_ticket) AS total_adjuntos,
    CASE
        WHEN t.fecha_resolucion IS NOT NULL
        THEN DATEDIFF(MINUTE, t.fecha_creacion, t.fecha_resolucion)
    END AS minutos_resolucion
FROM dbo.Tickets t
INNER JOIN dbo.Usuarios sol              ON sol.id_usuario = t.id_solicitante
LEFT  JOIN dbo.Usuarios tec              ON tec.id_usuario = t.id_tecnico_asignado
INNER JOIN dbo.Equipos e                 ON e.id_equipo = t.id_equipo
INNER JOIN dbo.Departamentos d           ON d.id_departamento = e.id_departamento
INNER JOIN dbo.CategoriasProblema c      ON c.id_categoria = t.id_categoria
LEFT  JOIN dbo.EncuestasFinalizacion enc ON enc.id_ticket = t.id_ticket;');
END
GO

CREATE OR ALTER VIEW dbo.vw_TicketsPorEstado
AS
SELECT estado, COUNT(*) AS total
FROM dbo.Tickets
GROUP BY estado;
GO

CREATE OR ALTER VIEW dbo.vw_TopEquiposFallas
AS
SELECT
    e.id_equipo,
    e.codigo_activo,
    e.nombre_equipo,
    e.categoria,
    d.nombre_departamento,
    COUNT(*) AS total_tickets,
    SUM(CASE WHEN t.estado IN (N'ABIERTO', N'ASIGNADO', N'EN_PROCESO') THEN 1 ELSE 0 END) AS abiertos,
    SUM(CASE WHEN t.estado = N'CERRADO' THEN 1 ELSE 0 END) AS cerrados
FROM dbo.Tickets t
INNER JOIN dbo.Equipos e        ON e.id_equipo = t.id_equipo
INNER JOIN dbo.Departamentos d  ON d.id_departamento = e.id_departamento
GROUP BY e.id_equipo, e.codigo_activo, e.nombre_equipo, e.categoria, d.nombre_departamento;
GO

CREATE OR ALTER VIEW dbo.vw_TopSolicitantes
AS
SELECT
    u.id_usuario,
    u.nombre_completo,
    u.usuario,
    d.nombre_departamento,
    COUNT(*) AS total_tickets,
    SUM(CASE WHEN t.estado IN (N'ABIERTO', N'ASIGNADO', N'EN_PROCESO') THEN 1 ELSE 0 END) AS abiertos
FROM dbo.Tickets t
INNER JOIN dbo.Usuarios u       ON u.id_usuario = t.id_solicitante
INNER JOIN dbo.Departamentos d  ON d.id_departamento = u.id_departamento
GROUP BY u.id_usuario, u.nombre_completo, u.usuario, d.nombre_departamento;
GO

CREATE OR ALTER VIEW dbo.vw_TiemposResolucion
AS
SELECT
    t.id_tecnico_asignado,
    u.nombre_completo AS tecnico,
    c.nombre_categoria,
    COUNT(*) AS resueltos,
    AVG(CAST(DATEDIFF(MINUTE, t.fecha_creacion, t.fecha_resolucion) AS DECIMAL(12,2))) AS promedio_minutos
FROM dbo.Tickets t
INNER JOIN dbo.Usuarios u              ON u.id_usuario = t.id_tecnico_asignado
INNER JOIN dbo.CategoriasProblema c    ON c.id_categoria = t.id_categoria
WHERE t.fecha_resolucion IS NOT NULL
GROUP BY t.id_tecnico_asignado, u.nombre_completo, c.nombre_categoria;
GO

CREATE OR ALTER VIEW dbo.vw_SatisfaccionResumen
AS
SELECT
    COUNT(*) AS total_encuestas,
    AVG(CAST(nivel_satisfaccion AS DECIMAL(4,2))) AS promedio_satisfaccion,
    SUM(CASE WHEN soluciono_problema = 1 THEN 1 ELSE 0 END) AS solucionados,
    SUM(CASE WHEN soluciono_problema = 0 THEN 1 ELSE 0 END) AS no_solucionados
FROM dbo.EncuestasFinalizacion;
GO

CREATE OR ALTER VIEW dbo.vw_TicketsTendencia
AS
SELECT
    CAST(fecha_creacion AS DATE) AS dia,
    COUNT(*) AS total,
    SUM(CASE WHEN estado IN (N'RESUELTO', N'CERRADO') THEN 1 ELSE 0 END) AS atendidos
FROM dbo.Tickets
WHERE fecha_creacion >= DATEADD(DAY, -90, CAST(SYSDATETIME() AS DATE))
GROUP BY CAST(fecha_creacion AS DATE);
GO
