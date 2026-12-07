/* ============================================================================
   DB_MACSA_TICKETS - Notificaciones de la aplicacion movil/web.
   Script idempotente: se puede ejecutar varias veces sin duplicar objetos.
   ============================================================================ */

USE DB_MACSA_TICKETS;
GO

SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.Notificaciones', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Notificaciones (
        id_notificacion  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Notificaciones PRIMARY KEY,
        id_usuario       INT           NOT NULL,
        id_ticket        INT           NULL,
        tipo             NVARCHAR(40)  NOT NULL,
        titulo           NVARCHAR(150) NOT NULL,
        mensaje          NVARCHAR(300) NOT NULL,
        leida            BIT           NOT NULL CONSTRAINT DF_Notificaciones_Leida DEFAULT (0),
        fecha_creacion   DATETIME2(0)  NOT NULL CONSTRAINT DF_Notificaciones_FechaCreacion DEFAULT (SYSDATETIME()),
        fecha_lectura    DATETIME2(0)  NULL,
        CONSTRAINT FK_Notificaciones_Usuarios
            FOREIGN KEY (id_usuario) REFERENCES dbo.Usuarios (id_usuario),
        CONSTRAINT FK_Notificaciones_Tickets
            FOREIGN KEY (id_ticket) REFERENCES dbo.Tickets (id_ticket),
        CONSTRAINT CK_Notificaciones_Tipo
            CHECK (tipo IN (N'TICKET_CREADO', N'ESTADO_ACTUALIZADO'))
    );
END
GO

IF NOT EXISTS (
    SELECT 1
      FROM sys.indexes
     WHERE name = N'IX_Notificaciones_Usuario'
       AND object_id = OBJECT_ID(N'dbo.Notificaciones')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_Notificaciones_Usuario
        ON dbo.Notificaciones (id_usuario, leida, fecha_creacion DESC)
        INCLUDE (id_ticket, tipo, titulo, mensaje);
END
GO
