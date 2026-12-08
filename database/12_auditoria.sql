/* ============================================================================
   Auditoria global de acciones y eliminaciones.

   Los registros se escriben ANTES de ejecutar una baja logica (o cualquier
   otra mutacion) para conservar el estado previo del registro afectado.

   No se definen FOREIGN KEY hacia Tickets, Equipos, Empleados ni Usuarios:
   el historial debe sobrevivir aunque la entidad se de de baja o se elimine.
   El nombre y el rol del actor son snapshots tomados del token JWT.
   Script idempotente: se puede ejecutar en cada db:setup.
   ============================================================================ */

USE DB_MACSA_TICKETS;
GO

SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.AuditoriaAcciones', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AuditoriaAcciones (
        id_auditoria    INT           NOT NULL IDENTITY(1, 1)
            CONSTRAINT PK_AuditoriaAcciones PRIMARY KEY,
        entidad         NVARCHAR(50)  NOT NULL,
        registro_id     INT           NOT NULL,
        accion          NVARCHAR(30)  NOT NULL,
        id_usuario_actor INT          NULL,
        nombre_actor    NVARCHAR(120) NULL,
        rol_actor       NVARCHAR(50)  NULL,
        resumen_datos   NVARCHAR(MAX) NOT NULL,
        fecha_evento    DATETIME2(0)  NOT NULL
            CONSTRAINT DF_AuditoriaAcciones_FechaEvento DEFAULT (DATEADD(HOUR, -6, SYSUTCDATETIME()))
    );
END
GO

/* Honduras no tiene horario de verano: la hora local es siempre UTC-6.
   Se reemplaza el default anterior (SYSDATETIME) en bases ya creadas. */
DECLARE @sql_default NVARCHAR(MAX);

SELECT @sql_default = N'ALTER TABLE dbo.AuditoriaAcciones DROP CONSTRAINT ' + QUOTENAME(dc.name)
  FROM sys.default_constraints dc
 INNER JOIN sys.columns c ON c.default_object_id = dc.object_id
 WHERE c.object_id = OBJECT_ID(N'dbo.AuditoriaAcciones', N'U')
   AND c.name = N'fecha_evento';

IF @sql_default IS NOT NULL EXEC sp_executesql @sql_default;
GO

ALTER TABLE dbo.AuditoriaAcciones
    ADD CONSTRAINT DF_AuditoriaAcciones_FechaEvento
    DEFAULT (DATEADD(HOUR, -6, SYSUTCDATETIME())) FOR fecha_evento;
GO

IF COL_LENGTH(N'dbo.AuditoriaAcciones', N'id_usuario_actor') IS NOT NULL
   AND NOT EXISTS (
       SELECT 1 FROM sys.columns
        WHERE object_id = OBJECT_ID(N'dbo.AuditoriaAcciones', N'U')
          AND name = N'id_usuario_actor'
          AND is_nullable = 1
   )
BEGIN
    ALTER TABLE dbo.AuditoriaAcciones ALTER COLUMN id_usuario_actor INT NULL;
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
     WHERE object_id = OBJECT_ID(N'dbo.AuditoriaAcciones', N'U')
       AND name = N'IX_AuditoriaAcciones_Fecha'
)
BEGIN
    CREATE INDEX IX_AuditoriaAcciones_Fecha
        ON dbo.AuditoriaAcciones (fecha_evento DESC, id_auditoria DESC);
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
     WHERE object_id = OBJECT_ID(N'dbo.AuditoriaAcciones', N'U')
       AND name = N'IX_AuditoriaAcciones_Entidad'
)
BEGIN
    CREATE INDEX IX_AuditoriaAcciones_Entidad
        ON dbo.AuditoriaAcciones (entidad, fecha_evento DESC);
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
     WHERE object_id = OBJECT_ID(N'dbo.AuditoriaAcciones', N'U')
       AND name = N'IX_AuditoriaAcciones_Actor'
)
BEGIN
    CREATE INDEX IX_AuditoriaAcciones_Actor
        ON dbo.AuditoriaAcciones (id_usuario_actor, fecha_evento DESC);
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
     WHERE object_id = OBJECT_ID(N'dbo.AuditoriaAcciones', N'U')
       AND name = N'IX_AuditoriaAcciones_Rol'
)
BEGIN
    CREATE INDEX IX_AuditoriaAcciones_Rol
        ON dbo.AuditoriaAcciones (rol_actor, fecha_evento DESC);
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
     WHERE object_id = OBJECT_ID(N'dbo.AuditoriaAcciones', N'U')
       AND name = N'IX_AuditoriaAcciones_Registro'
)
BEGIN
    CREATE INDEX IX_AuditoriaAcciones_Registro
        ON dbo.AuditoriaAcciones (entidad, registro_id, fecha_evento DESC);
END
GO

/* La auditoria es inmutable: nadie puede alterar ni borrar el historial. */
CREATE OR ALTER TRIGGER dbo.TR_AuditoriaAcciones_Inmutable
    ON dbo.AuditoriaAcciones
    INSTEAD OF UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    THROW 50018, N'El historial de auditoria es inmutable.', 1;
END
GO
