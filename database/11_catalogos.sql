/* ============================================================================
   Catalogos operativos consultables por la API y por la app Flutter.
   LosCodigos de estado/prioridad siguen siendo los valores validados por los
   CHECK de Tickets; aqui se guardan etiqueta, color y orden de presentacion.
   Script idempotente: se puede ejecutar en cada db:setup.
   ============================================================================ */

USE DB_MACSA_TICKETS;
GO

SET NOCOUNT ON;
GO

/* Estados de ticket --------------------------------------------------------- */
IF OBJECT_ID(N'dbo.TicketEstados', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TicketEstados (
        clave    NVARCHAR(20) NOT NULL CONSTRAINT PK_TicketEstados PRIMARY KEY,
        etiqueta NVARCHAR(50) NOT NULL,
        color    NVARCHAR(16) NULL,
        orden    INT          NOT NULL CONSTRAINT DF_TicketEstados_Orden DEFAULT (0),
        activo   BIT          NOT NULL CONSTRAINT DF_TicketEstados_Activo DEFAULT (1)
    );
END
GO

INSERT INTO dbo.TicketEstados (clave, etiqueta, color, orden)
SELECT v.clave, v.etiqueta, v.color, v.orden
FROM (VALUES
    (N'ABIERTO',    N'Abierto',    N'#1B4965', 1),
    (N'ASIGNADO',   N'Asignado',   N'#496B84', 2),
    (N'EN_PROCESO', N'En proceso', N'#6E8BA1', 3),
    (N'RESUELTO',   N'Resuelto',   N'#3F7A75', 4),
    (N'CERRADO',    N'Cerrado',    N'#54697A', 5),
    (N'CANCELADO',  N'Cancelado',  N'#8A949C', 6)
) AS v(clave, etiqueta, color, orden)
WHERE NOT EXISTS (SELECT 1 FROM dbo.TicketEstados e WHERE e.clave = v.clave);
GO

/* Prioridades de ticket ----------------------------------------------------- */
IF OBJECT_ID(N'dbo.TicketPrioridades', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TicketPrioridades (
        clave            NVARCHAR(20) NOT NULL CONSTRAINT PK_TicketPrioridades PRIMARY KEY,
        etiqueta         NVARCHAR(50) NOT NULL,
        color            NVARCHAR(16) NULL,
        orden            INT          NOT NULL CONSTRAINT DF_TicketPrioridades_Orden DEFAULT (0),
        es_predeterminada BIT         NOT NULL CONSTRAINT DF_TicketPrioridades_Predeterminada DEFAULT (0),
        activo           BIT          NOT NULL CONSTRAINT DF_TicketPrioridades_Activo DEFAULT (1)
    );
END
GO

INSERT INTO dbo.TicketPrioridades (clave, etiqueta, color, orden, es_predeterminada)
SELECT v.clave, v.etiqueta, v.color, v.orden, v.es_predeterminada
FROM (VALUES
    (N'BAJA',    N'Baja',    N'#6B7B88', 1, CAST(0 AS BIT)),
    (N'MEDIA',   N'Media',   N'#1B4965', 2, CAST(1 AS BIT)),
    (N'ALTA',    N'Alta',    N'#9A7040', 3, CAST(0 AS BIT)),
    (N'CRITICA', N'Critica', N'#A34242', 4, CAST(0 AS BIT))
) AS v(clave, etiqueta, color, orden, es_predeterminada)
WHERE NOT EXISTS (SELECT 1 FROM dbo.TicketPrioridades p WHERE p.clave = v.clave);
GO

/* Categorias de equipo (dominio distinto de CategoriasProblema) ------------- */
IF OBJECT_ID(N'dbo.CategoriasEquipo', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CategoriasEquipo (
        id_categoria_equipo INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_CategoriasEquipo PRIMARY KEY,
        nombre              NVARCHAR(50) NOT NULL CONSTRAINT UQ_CategoriasEquipo_Nombre UNIQUE,
        orden               INT          NOT NULL CONSTRAINT DF_CategoriasEquipo_Orden DEFAULT (0),
        activo              BIT          NOT NULL CONSTRAINT DF_CategoriasEquipo_Activo DEFAULT (1)
    );
END
GO

INSERT INTO dbo.CategoriasEquipo (nombre, orden)
SELECT v.nombre, v.orden
FROM (VALUES
    (N'PC', 1), (N'Laptop', 2), (N'Impresora', 3), (N'Bascula', 4),
    (N'Switch', 5), (N'Router', 6), (N'Servidor', 7), (N'UPS', 8),
    (N'Refrigeracion', 9), (N'Panel de control', 10), (N'Lector', 11), (N'Terminal', 12)
) AS v(nombre, orden)
WHERE NOT EXISTS (SELECT 1 FROM dbo.CategoriasEquipo c WHERE c.nombre = v.nombre);
GO

/* Cualquier categoria historica queda disponible sin perder datos. */
INSERT INTO dbo.CategoriasEquipo (nombre, orden)
SELECT DISTINCT e.categoria, 99
FROM dbo.Equipos e
WHERE NOT EXISTS (SELECT 1 FROM dbo.CategoriasEquipo c WHERE c.nombre = e.categoria);
GO

/* Estados operativos de equipo ---------------------------------------------- */
IF OBJECT_ID(N'dbo.EstadosOperativosEquipo', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EstadosOperativosEquipo (
        clave    NVARCHAR(30) NOT NULL CONSTRAINT PK_EstadosOperativosEquipo PRIMARY KEY,
        etiqueta NVARCHAR(50) NOT NULL,
        orden    INT          NOT NULL CONSTRAINT DF_EstadosOperativosEquipo_Orden DEFAULT (0),
        activo   BIT          NOT NULL CONSTRAINT DF_EstadosOperativosEquipo_Activo DEFAULT (1)
    );
END
GO

INSERT INTO dbo.EstadosOperativosEquipo (clave, etiqueta, orden)
SELECT v.clave, v.etiqueta, v.orden
FROM (VALUES
    (N'OPERATIVO',          N'Operativo',          1),
    (N'EN_MANTENIMIENTO',   N'En mantenimiento',   2),
    (N'DE_BAJA',            N'De baja',            3),
    (N'FUERA_DE_SERVICIO',  N'Fuera de servicio',  4)
) AS v(clave, etiqueta, orden)
WHERE NOT EXISTS (SELECT 1 FROM dbo.EstadosOperativosEquipo e WHERE e.clave = v.clave);
GO

/* Flag estable de departamento administrativo (evita comparar por texto). */
IF COL_LENGTH(N'dbo.Departamentos', N'es_administracion') IS NULL
    ALTER TABLE dbo.Departamentos
        ADD es_administracion BIT NOT NULL CONSTRAINT DF_Departamentos_EsAdministracion DEFAULT (0);
GO

UPDATE dbo.Departamentos
   SET es_administracion = 1
 WHERE es_administracion = 0
   AND LOWER(nombre_departamento) IN (N'administracion', N'administración', N'administración ');
GO

/* Relaciones por codigo de catalogo; los CHECK se conservan como defensa. */
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Tickets_EstadosCatalogo')
    ALTER TABLE dbo.Tickets
        ADD CONSTRAINT FK_Tickets_EstadosCatalogo
        FOREIGN KEY (estado) REFERENCES dbo.TicketEstados (clave);
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Tickets_PrioridadesCatalogo')
    ALTER TABLE dbo.Tickets
        ADD CONSTRAINT FK_Tickets_PrioridadesCatalogo
        FOREIGN KEY (prioridad) REFERENCES dbo.TicketPrioridades (clave);
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Equipos_EstadosOperativosCatalogo')
    ALTER TABLE dbo.Equipos
        ADD CONSTRAINT FK_Equipos_EstadosOperativosCatalogo
        FOREIGN KEY (estado_operativo) REFERENCES dbo.EstadosOperativosEquipo (clave);
GO

IF COL_LENGTH(N'dbo.Equipos', N'id_categoria_equipo') IS NULL
    ALTER TABLE dbo.Equipos ADD id_categoria_equipo INT NULL;
GO

UPDATE e
   SET e.id_categoria_equipo = c.id_categoria_equipo
  FROM dbo.Equipos e
  INNER JOIN dbo.CategoriasEquipo c ON c.nombre = e.categoria
 WHERE e.id_categoria_equipo IS NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Equipos_CategoriasEquipo')
    ALTER TABLE dbo.Equipos
        ADD CONSTRAINT FK_Equipos_CategoriasEquipo
        FOREIGN KEY (id_categoria_equipo) REFERENCES dbo.CategoriasEquipo (id_categoria_equipo);
GO
