/* ============================================================================
   DB_MACSA_TICKETS - Esquema base (3FN)
   Sistema de tickets de soporte tecnico - Grupo Macsa
   Ejecutar con: npm run db:setup
   ============================================================================ */

IF DB_ID(N'DB_MACSA_TICKETS') IS NULL
BEGIN
    CREATE DATABASE DB_MACSA_TICKETS;
END
GO

USE DB_MACSA_TICKETS;
GO

SET NOCOUNT ON;
GO

/* ---------------------------------------------------------------------------
   1. Catalogo de roles
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.Roles', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Roles (
        id_rol        INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Roles PRIMARY KEY,
        nombre_rol    NVARCHAR(50)  NOT NULL CONSTRAINT UQ_Roles_Nombre UNIQUE,
        descripcion   NVARCHAR(150) NULL,
        activo        BIT           NOT NULL CONSTRAINT DF_Roles_Activo DEFAULT (1)
    );
END
GO

/* ---------------------------------------------------------------------------
   2. Catalogo de departamentos / areas de la planta
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.Departamentos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Departamentos (
        id_departamento      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Departamentos PRIMARY KEY,
        nombre_departamento  NVARCHAR(100) NOT NULL CONSTRAINT UQ_Departamentos_Nombre UNIQUE,
        ubicacion_planta     NVARCHAR(100) NULL,
        activo               BIT           NOT NULL CONSTRAINT DF_Departamentos_Activo DEFAULT (1)
    );
END
GO

/* ---------------------------------------------------------------------------
   3. Usuarios
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.Usuarios', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Usuarios (
        id_usuario       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Usuarios PRIMARY KEY,
        id_rol           INT           NOT NULL,
        id_departamento  INT           NOT NULL,
        nombre_completo  NVARCHAR(120) NOT NULL,
        usuario          NVARCHAR(50)  NOT NULL CONSTRAINT UQ_Usuarios_Usuario UNIQUE,
        password_hash    NVARCHAR(255) NOT NULL,
        correo           NVARCHAR(100) NULL,
        telefono         NVARCHAR(20)  NULL,
        activo           BIT           NOT NULL CONSTRAINT DF_Usuarios_Activo DEFAULT (1),
        ultimo_acceso    DATETIME2(0)  NULL,
        fecha_creacion   DATETIME2(0)  NOT NULL CONSTRAINT DF_Usuarios_FechaCreacion DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_Usuarios_Roles
            FOREIGN KEY (id_rol) REFERENCES dbo.Roles (id_rol),
        CONSTRAINT FK_Usuarios_Departamentos
            FOREIGN KEY (id_departamento) REFERENCES dbo.Departamentos (id_departamento)
    );
END
GO

/* ---------------------------------------------------------------------------
   4. Catalogo de equipos / activos
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.Equipos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Equipos (
        id_equipo         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Equipos PRIMARY KEY,
        codigo_activo     NVARCHAR(50)  NOT NULL CONSTRAINT UQ_Equipos_Codigo UNIQUE,
        nombre_equipo     NVARCHAR(100) NOT NULL,
        categoria         NVARCHAR(50)  NOT NULL,
        marca             NVARCHAR(50)  NULL,
        modelo            NVARCHAR(50)  NULL,
        serie             NVARCHAR(100) NULL,
        id_departamento   INT           NOT NULL,
        estado_operativo  NVARCHAR(30)  NOT NULL CONSTRAINT DF_Equipos_Estado DEFAULT (N'OPERATIVO'),
        activo            BIT            NOT NULL CONSTRAINT DF_Equipos_Activo DEFAULT (1),
        fecha_ingreso     DATE           NULL,
        CONSTRAINT FK_Equipos_Departamentos
            FOREIGN KEY (id_departamento) REFERENCES dbo.Departamentos (id_departamento),
        CONSTRAINT CK_Equipos_EstadoOperativo
            CHECK (estado_operativo IN (N'OPERATIVO', N'EN_MANTENIMIENTO', N'DE_BAJA', N'FUERA_DE_SERVICIO'))
    );
END
GO

/* ---------------------------------------------------------------------------
   5. Categorias de falla
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.CategoriasProblema', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CategoriasProblema (
        id_categoria      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CategoriasProblema PRIMARY KEY,
        nombre_categoria  NVARCHAR(80)  NOT NULL CONSTRAINT UQ_CategoriasProblema_Nombre UNIQUE,
        descripcion       NVARCHAR(200) NULL,
        activo            BIT           NOT NULL CONSTRAINT DF_CategoriasProblema_Activo DEFAULT (1)
    );
END
GO

/* ---------------------------------------------------------------------------
   6. Secuencia para folios TCK-YYYY-####
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.SecuenciasTicket', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SecuenciasTicket (
        anio               INT NOT NULL CONSTRAINT PK_SecuenciasTicket PRIMARY KEY,
        ultimo_consecutivo INT NOT NULL CONSTRAINT DF_SecuenciasTicket_Ultimo DEFAULT (0)
    );
END
GO

/* ---------------------------------------------------------------------------
   7. Tickets
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.Tickets', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Tickets (
        id_ticket            INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Tickets PRIMARY KEY,
        codigo_ticket        NVARCHAR(20)  NULL,
        id_solicitante       INT           NOT NULL,
        id_tecnico_asignado  INT           NULL,
        id_equipo            INT           NOT NULL,
        id_categoria         INT           NOT NULL,
        asunto               NVARCHAR(150) NOT NULL,
        descripcion_problema NVARCHAR(MAX) NOT NULL,
        como_ocurrio         NVARCHAR(MAX) NULL,
        prioridad            NVARCHAR(20)  NOT NULL CONSTRAINT DF_Tickets_Prioridad DEFAULT (N'MEDIA'),
        estado               NVARCHAR(20)  NOT NULL CONSTRAINT DF_Tickets_Estado DEFAULT (N'ABIERTO'),
        fecha_creacion       DATETIME2(0)  NOT NULL CONSTRAINT DF_Tickets_FechaCreacion DEFAULT (SYSDATETIME()),
        fecha_asignacion     DATETIME2(0)  NULL,
        fecha_resolucion     DATETIME2(0)  NULL,
        fecha_cierre         DATETIME2(0)  NULL,
        fecha_actualizacion  DATETIME2(0)  NOT NULL CONSTRAINT DF_Tickets_FechaActualizacion DEFAULT (SYSDATETIME()),
        row_version          ROWVERSION    NOT NULL,
        CONSTRAINT FK_Tickets_Solicitante
            FOREIGN KEY (id_solicitante) REFERENCES dbo.Usuarios (id_usuario),
        CONSTRAINT FK_Tickets_Tecnico
            FOREIGN KEY (id_tecnico_asignado) REFERENCES dbo.Usuarios (id_usuario),
        CONSTRAINT FK_Tickets_Equipos
            FOREIGN KEY (id_equipo) REFERENCES dbo.Equipos (id_equipo),
        CONSTRAINT FK_Tickets_Categorias
            FOREIGN KEY (id_categoria) REFERENCES dbo.CategoriasProblema (id_categoria),
        CONSTRAINT CK_Tickets_Prioridad
            CHECK (prioridad IN (N'BAJA', N'MEDIA', N'ALTA', N'CRITICA')),
        CONSTRAINT CK_Tickets_Estado
            CHECK (estado IN (N'ABIERTO', N'ASIGNADO', N'EN_PROCESO', N'RESUELTO', N'CERRADO', N'CANCELADO')),
        CONSTRAINT CK_Tickets_Fechas
            CHECK (
                (fecha_asignacion IS NULL OR fecha_asignacion >= fecha_creacion) AND
                (fecha_resolucion IS NULL OR fecha_resolucion >= fecha_creacion) AND
                (fecha_cierre IS NULL OR fecha_cierre >= fecha_creacion)
            )
    );
END
GO

/* ---------------------------------------------------------------------------
   8. Evidencias y capturas multimedia
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.TicketAdjuntos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TicketAdjuntos (
        id_adjunto               INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_TicketAdjuntos PRIMARY KEY,
        id_ticket                INT           NOT NULL,
        nombre_archivo_original  NVARCHAR(255) NOT NULL,
        nombre_archivo_servidor  NVARCHAR(255) NOT NULL,
        ruta_almacenamiento      NVARCHAR(500) NOT NULL,
        mime_type                NVARCHAR(100) NULL,
        tamanio_bytes            BIGINT        NULL,
        fecha_subida             DATETIME2(0)  NOT NULL CONSTRAINT DF_TicketAdjuntos_Fecha DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_TicketAdjuntos_Tickets
            FOREIGN KEY (id_ticket) REFERENCES dbo.Tickets (id_ticket),
        CONSTRAINT CK_TicketAdjuntos_Tamanio
            CHECK (tamanio_bytes IS NULL OR tamanio_bytes > 0)
    );
END
GO

/* ---------------------------------------------------------------------------
   9. Kardex / historial inmutable de auditoria
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.HistorialTickets', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.HistorialTickets (
        id_historial      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_HistorialTickets PRIMARY KEY,
        id_ticket         INT           NOT NULL,
        id_usuario_accion INT           NOT NULL,
        estado_anterior   NVARCHAR(20)  NULL,
        estado_nuevo      NVARCHAR(20)  NULL,
        accion            NVARCHAR(100) NOT NULL,
        observacion       NVARCHAR(MAX) NULL,
        fecha_registro    DATETIME2(0)  NOT NULL CONSTRAINT DF_HistorialTickets_Fecha DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_HistorialTickets_Tickets
            FOREIGN KEY (id_ticket) REFERENCES dbo.Tickets (id_ticket),
        CONSTRAINT FK_HistorialTickets_Usuarios
            FOREIGN KEY (id_usuario_accion) REFERENCES dbo.Usuarios (id_usuario)
    );
END
GO

/* ---------------------------------------------------------------------------
   10. Encuesta de finalizacion y satisfaccion
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.EncuestasFinalizacion', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EncuestasFinalizacion (
        id_encuesta           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EncuestasFinalizacion PRIMARY KEY,
        id_ticket             INT           NOT NULL CONSTRAINT UQ_EncuestasFinalizacion_Ticket UNIQUE,
        id_usuario_evaluador  INT           NOT NULL,
        soluciono_problema    BIT           NOT NULL,
        nivel_satisfaccion    INT           NOT NULL,
        comentarios           NVARCHAR(MAX) NULL,
        fecha_respuesta       DATETIME2(0)  NOT NULL CONSTRAINT DF_EncuestasFinalizacion_Fecha DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_EncuestasFinalizacion_Tickets
            FOREIGN KEY (id_ticket) REFERENCES dbo.Tickets (id_ticket),
        CONSTRAINT FK_EncuestasFinalizacion_Usuarios
            FOREIGN KEY (id_usuario_evaluador) REFERENCES dbo.Usuarios (id_usuario),
        CONSTRAINT CK_EncuestasFinalizacion_Nivel
            CHECK (nivel_satisfaccion BETWEEN 1 AND 5)
    );
END
GO

/* ---------------------------------------------------------------------------
   11. Indices de rendimiento
   --------------------------------------------------------------------------- */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Tickets_Codigo' AND object_id = OBJECT_ID(N'dbo.Tickets'))
    CREATE UNIQUE NONCLUSTERED INDEX UX_Tickets_Codigo
        ON dbo.Tickets (codigo_ticket) WHERE codigo_ticket IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Tickets_Estado_Fecha' AND object_id = OBJECT_ID(N'dbo.Tickets'))
    CREATE NONCLUSTERED INDEX IX_Tickets_Estado_Fecha
        ON dbo.Tickets (estado, fecha_creacion DESC) INCLUDE (prioridad, id_tecnico_asignado);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Tickets_FechaCreacion' AND object_id = OBJECT_ID(N'dbo.Tickets'))
    CREATE NONCLUSTERED INDEX IX_Tickets_FechaCreacion
        ON dbo.Tickets (fecha_creacion DESC);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Tickets_Equipo' AND object_id = OBJECT_ID(N'dbo.Tickets'))
    CREATE NONCLUSTERED INDEX IX_Tickets_Equipo
        ON dbo.Tickets (id_equipo) INCLUDE (estado, fecha_creacion);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Tickets_Solicitante' AND object_id = OBJECT_ID(N'dbo.Tickets'))
    CREATE NONCLUSTERED INDEX IX_Tickets_Solicitante
        ON dbo.Tickets (id_solicitante) INCLUDE (estado, fecha_creacion);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Tickets_Tecnico' AND object_id = OBJECT_ID(N'dbo.Tickets'))
    CREATE NONCLUSTERED INDEX IX_Tickets_Tecnico
        ON dbo.Tickets (id_tecnico_asignado) INCLUDE (estado, fecha_creacion);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Tickets_Categoria' AND object_id = OBJECT_ID(N'dbo.Tickets'))
    CREATE NONCLUSTERED INDEX IX_Tickets_Categoria
        ON dbo.Tickets (id_categoria);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_HistorialTickets_Ticket_Fecha' AND object_id = OBJECT_ID(N'dbo.HistorialTickets'))
    CREATE NONCLUSTERED INDEX IX_HistorialTickets_Ticket_Fecha
        ON dbo.HistorialTickets (id_ticket, fecha_registro);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_HistorialTickets_Usuario' AND object_id = OBJECT_ID(N'dbo.HistorialTickets'))
    CREATE NONCLUSTERED INDEX IX_HistorialTickets_Usuario
        ON dbo.HistorialTickets (id_usuario_accion);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_TicketAdjuntos_Ticket' AND object_id = OBJECT_ID(N'dbo.TicketAdjuntos'))
    CREATE NONCLUSTERED INDEX IX_TicketAdjuntos_Ticket
        ON dbo.TicketAdjuntos (id_ticket);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Usuarios_Rol' AND object_id = OBJECT_ID(N'dbo.Usuarios'))
    CREATE NONCLUSTERED INDEX IX_Usuarios_Rol
        ON dbo.Usuarios (id_rol, activo);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Usuarios_Departamento' AND object_id = OBJECT_ID(N'dbo.Usuarios'))
    CREATE NONCLUSTERED INDEX IX_Usuarios_Departamento
        ON dbo.Usuarios (id_departamento);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Usuarios_Correo' AND object_id = OBJECT_ID(N'dbo.Usuarios'))
    CREATE UNIQUE NONCLUSTERED INDEX UX_Usuarios_Correo
        ON dbo.Usuarios (correo) WHERE correo IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Equipos_Departamento' AND object_id = OBJECT_ID(N'dbo.Equipos'))
    CREATE NONCLUSTERED INDEX IX_Equipos_Departamento
        ON dbo.Equipos (id_departamento, activo);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EncuestasFinalizacion_Evaluador' AND object_id = OBJECT_ID(N'dbo.EncuestasFinalizacion'))
    CREATE NONCLUSTERED INDEX IX_EncuestasFinalizacion_Evaluador
        ON dbo.EncuestasFinalizacion (id_usuario_evaluador);
GO
