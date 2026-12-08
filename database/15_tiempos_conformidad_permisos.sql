/* ============================================================================
   DB_MACSA_TICKETS - Tiempos de atencion, pausas, conformidad del solicitante,
   permisos operativos por tecnico y evidencia fotografica de la encuesta.
   Script idempotente: se puede ejecutar varias veces sin duplicar objetos.
   ============================================================================ */

USE DB_MACSA_TICKETS;
GO

SET NOCOUNT ON;
GO

/* --------------------------------------------------------------------------
   1) Tickets: hitos de atencion, pausas, tiempo efectivo y conformidad.
   -------------------------------------------------------------------------- */
IF COL_LENGTH(N'dbo.Tickets', N'fecha_inicio_atencion') IS NULL
    ALTER TABLE dbo.Tickets ADD fecha_inicio_atencion DATETIME2(0) NULL;
GO
IF COL_LENGTH(N'dbo.Tickets', N'minutos_pausa') IS NULL
    ALTER TABLE dbo.Tickets ADD minutos_pausa INT NOT NULL CONSTRAINT DF_Tickets_MinutosPausa DEFAULT (0);
GO
IF COL_LENGTH(N'dbo.Tickets', N'esta_en_pausa') IS NULL
    ALTER TABLE dbo.Tickets ADD esta_en_pausa BIT NOT NULL CONSTRAINT DF_Tickets_EstaEnPausa DEFAULT (0);
GO
IF COL_LENGTH(N'dbo.Tickets', N'fecha_pausa') IS NULL
    ALTER TABLE dbo.Tickets ADD fecha_pausa DATETIME2(0) NULL;
GO
IF COL_LENGTH(N'dbo.Tickets', N'motivo_pausa') IS NULL
    ALTER TABLE dbo.Tickets ADD motivo_pausa NVARCHAR(500) NULL;
GO
IF COL_LENGTH(N'dbo.Tickets', N'minutos_trabajados') IS NULL
    ALTER TABLE dbo.Tickets ADD minutos_trabajados INT NULL;
GO
IF COL_LENGTH(N'dbo.Tickets', N'conformidad') IS NULL
    ALTER TABLE dbo.Tickets ADD conformidad NVARCHAR(20) NULL;
GO
IF COL_LENGTH(N'dbo.Tickets', N'fecha_conformidad') IS NULL
    ALTER TABLE dbo.Tickets ADD fecha_conformidad DATETIME2(0) NULL;
GO
IF COL_LENGTH(N'dbo.Tickets', N'motivo_rechazo') IS NULL
    ALTER TABLE dbo.Tickets ADD motivo_rechazo NVARCHAR(500) NULL;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Tickets_Conformidad'
)
BEGIN
    ALTER TABLE dbo.Tickets
        ADD CONSTRAINT CK_Tickets_Conformidad
        CHECK (conformidad IS NULL OR conformidad IN (N'ACEPTA', N'RECHAZA'));
END
GO

/* --------------------------------------------------------------------------
   2) Encuesta: categoria de atencion y evidencia fotografica opcional.
   -------------------------------------------------------------------------- */
IF COL_LENGTH(N'dbo.EncuestasFinalizacion', N'categoria') IS NULL
    ALTER TABLE dbo.EncuestasFinalizacion ADD categoria NVARCHAR(50) NULL;
GO
IF COL_LENGTH(N'dbo.EncuestasFinalizacion', N'ruta_foto') IS NULL
    ALTER TABLE dbo.EncuestasFinalizacion ADD ruta_foto NVARCHAR(500) NULL;
GO
IF COL_LENGTH(N'dbo.EncuestasFinalizacion', N'mime_foto') IS NULL
    ALTER TABLE dbo.EncuestasFinalizacion ADD mime_foto NVARCHAR(100) NULL;
GO
IF COL_LENGTH(N'dbo.EncuestasFinalizacion', N'tamanio_foto') IS NULL
    ALTER TABLE dbo.EncuestasFinalizacion ADD tamanio_foto BIGINT NULL;
GO

/* --------------------------------------------------------------------------
   3) Permisos operativos por usuario (solo aplican a tecnicos de IT).
      Sin fila = valores por defecto: pausar/reanudar/resolver habilitados y
      reasignar deshabilitado (comportamiento historico).
   -------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.UsuarioPermisos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.UsuarioPermisos (
        id_usuario          INT          NOT NULL CONSTRAINT PK_UsuarioPermisos PRIMARY KEY,
        puede_pausar        BIT          NOT NULL CONSTRAINT DF_UsuarioPermisos_Pausar DEFAULT (1),
        puede_reanudar      BIT          NOT NULL CONSTRAINT DF_UsuarioPermisos_Reanudar DEFAULT (1),
        puede_reasignar     BIT          NOT NULL CONSTRAINT DF_UsuarioPermisos_Reasignar DEFAULT (0),
        puede_resolver      BIT          NOT NULL CONSTRAINT DF_UsuarioPermisos_Resolver DEFAULT (1),
        fecha_actualizacion DATETIME2(0) NOT NULL CONSTRAINT DF_UsuarioPermisos_Fecha DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_UsuarioPermisos_Usuarios
            FOREIGN KEY (id_usuario) REFERENCES dbo.Usuarios (id_usuario)
    );
END
GO

/* --------------------------------------------------------------------------
   4) Trigger de estados: permite reabrir un ticket RESUELTO cuando el
      solicitante reporta que el problema persiste.
   -------------------------------------------------------------------------- */
CREATE OR ALTER TRIGGER dbo.TR_Tickets_ValidarTransicion
ON dbo.Tickets
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT UPDATE(estado)
        RETURN;

    IF EXISTS (
        SELECT 1
          FROM inserted i
          INNER JOIN deleted d ON d.id_ticket = i.id_ticket
         WHERE i.estado <> d.estado
           AND NOT (
                (d.estado = N'ABIERTO'    AND i.estado IN (N'ASIGNADO', N'EN_PROCESO', N'CANCELADO')) OR
                (d.estado = N'ASIGNADO'   AND i.estado IN (N'EN_PROCESO', N'ABIERTO', N'CANCELADO')) OR
                (d.estado = N'EN_PROCESO' AND i.estado IN (N'RESUELTO', N'CANCELADO')) OR
                (d.estado = N'RESUELTO'   AND i.estado IN (N'CERRADO', N'EN_PROCESO'))
           )
    )
    BEGIN
        THROW 50010, N'Transicion de estado no permitida.', 1;
    END

    IF EXISTS (
        SELECT 1
          FROM inserted
         WHERE estado IN (N'ASIGNADO', N'EN_PROCESO', N'RESUELTO')
           AND id_tecnico_asignado IS NULL
    )
    BEGIN
        THROW 50011, N'El ticket requiere un tecnico asignado para ese estado.', 1;
    END
END
GO

/* --------------------------------------------------------------------------
   5) Encuesta valida sobre ticket RESUELTO (antes de conformidad) o CERRADO
      (si el solicitante confirmo la solucion y luego califica el servicio).
   -------------------------------------------------------------------------- */
CREATE OR ALTER TRIGGER dbo.TR_Encuestas_Validar
ON dbo.EncuestasFinalizacion
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
          FROM inserted e
          INNER JOIN dbo.Tickets t ON t.id_ticket = e.id_ticket
         WHERE t.estado NOT IN (N'RESUELTO', N'CERRADO')
            OR t.id_solicitante <> e.id_usuario_evaluador
    )
    BEGIN
        THROW 50014, N'La encuesta solo la registra el solicitante sobre un ticket RESUELTO o CERRADO.', 1;
    END
END
GO

/* --------------------------------------------------------------------------
   6) Vista de detalle con los nuevos campos de tiempos, conformidad y
      evidencia de la encuesta. Se recrea aqui (despues de 10_empleados.sql).
   -------------------------------------------------------------------------- */
CREATE OR ALTER VIEW dbo.vw_TicketsDetalle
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
    t.fecha_inicio_atencion,
    t.minutos_pausa,
    t.esta_en_pausa,
    t.fecha_pausa,
    t.motivo_pausa,
    t.minutos_trabajados,
    t.conformidad,
    t.fecha_conformidad,
    t.motivo_rechazo,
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
    enc.categoria       AS categoria_encuesta,
    enc.ruta_foto,
    enc.mime_foto,
    enc.tamanio_foto,
    enc.fecha_respuesta,
    (SELECT COUNT(*) FROM dbo.TicketAdjuntos a WHERE a.id_ticket = t.id_ticket) AS total_adjuntos,
    CASE
        WHEN t.minutos_trabajados IS NOT NULL
        THEN t.minutos_trabajados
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
LEFT  JOIN dbo.EncuestasFinalizacion enc ON enc.id_ticket = t.id_ticket;
GO
