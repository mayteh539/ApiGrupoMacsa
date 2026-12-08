/* ============================================================================
   DB_MACSA_TICKETS - Tokens FCM para notificaciones push con sonido.
   Script idempotente: se puede ejecutar varias veces sin duplicar objetos.
   ============================================================================ */

USE DB_MACSA_TICKETS;
GO

SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.DispositivosToken', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DispositivosToken (
        id_token        INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DispositivosToken PRIMARY KEY,
        id_usuario      INT           NOT NULL,
        token           NVARCHAR(512) NOT NULL,
        plataforma      NVARCHAR(20)  NOT NULL CONSTRAINT DF_DispositivosToken_Plataforma DEFAULT (N'android'),
        activo          BIT           NOT NULL CONSTRAINT DF_DispositivosToken_Activo DEFAULT (1),
        fecha_registro  DATETIME2(0)  NOT NULL CONSTRAINT DF_DispositivosToken_FechaRegistro DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_DispositivosToken_Usuarios
            FOREIGN KEY (id_usuario) REFERENCES dbo.Usuarios (id_usuario),
        CONSTRAINT CK_DispositivosToken_Plataforma
            CHECK (plataforma IN (N'android', N'ios'))
    );
END
GO

IF NOT EXISTS (
    SELECT 1
      FROM sys.indexes
     WHERE name = N'UX_DispositivosToken_Token'
       AND object_id = OBJECT_ID(N'dbo.DispositivosToken')
)
BEGIN
    CREATE UNIQUE INDEX UX_DispositivosToken_Token
        ON dbo.DispositivosToken (token, plataforma);
END
GO

IF NOT EXISTS (
    SELECT 1
      FROM sys.indexes
     WHERE name = N'IX_DispositivosToken_Usuario'
       AND object_id = OBJECT_ID(N'dbo.DispositivosToken')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_DispositivosToken_Usuario
        ON dbo.DispositivosToken (id_usuario, activo);
END
GO
