/* ============================================================================
   DB_MACSA_TICKETS - Maestro de empleados y trazabilidad de usuarios
   Sistema de tickets de soporte tecnico - Grupo Macsa
   Ejecutar con: npm run db:setup  (registrado en db-setup.ts)
   ============================================================================ */

USE DB_MACSA_TICKETS;
GO

SET QUOTED_IDENTIFIER ON;
GO
SET NOCOUNT ON;
GO

/* ---------------------------------------------------------------------------
   1. Maestro de empleados
   Los tres campos solicitados son nombre, puesto y area/centro de costo.
   es_personal_it distingue al equipo de IT: solo esos empleados pueden
   convertirse en ADMIN_IT o TECNICO_IT y, por lo tanto, recibir tickets.
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.Empleados', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Empleados (
        id_empleado        INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Empleados PRIMARY KEY,
        nombre             NVARCHAR(120) NOT NULL,
        puesto             NVARCHAR(100) NOT NULL,
        area_centro_costo  NVARCHAR(100) NOT NULL,
        es_personal_it     BIT           NOT NULL CONSTRAINT DF_Empleados_EsPersonalIT DEFAULT (0),
        correo             NVARCHAR(100) NULL,
        telefono           NVARCHAR(20)  NULL,
        activo             BIT           NOT NULL CONSTRAINT DF_Empleados_Activo DEFAULT (1),
        fecha_creacion     DATETIME2(0)  NOT NULL CONSTRAINT DF_Empleados_FechaCreacion DEFAULT (SYSDATETIME()),
        fecha_actualizacion DATETIME2(0) NOT NULL CONSTRAINT DF_Empleados_FechaActualizacion DEFAULT (SYSDATETIME())
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Empleados_Nombre' AND object_id = OBJECT_ID(N'dbo.Empleados'))
    CREATE NONCLUSTERED INDEX IX_Empleados_Nombre ON dbo.Empleados (nombre);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Empleados_AreaIT' AND object_id = OBJECT_ID(N'dbo.Empleados'))
    CREATE NONCLUSTERED INDEX IX_Empleados_AreaIT ON dbo.Empleados (es_personal_it, activo);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Empleados_Correo' AND object_id = OBJECT_ID(N'dbo.Empleados'))
    CREATE UNIQUE NONCLUSTERED INDEX UX_Empleados_Correo
        ON dbo.Empleados (correo) WHERE correo IS NOT NULL;
GO

/* ---------------------------------------------------------------------------
   2. Trazabilidad: todo usuario apunta al empleado del que proviene.
   La columna es nullable para no romper las cuentas ya existentes.
   --------------------------------------------------------------------------- */
IF COL_LENGTH(N'dbo.Usuarios', N'id_empleado') IS NULL
BEGIN
    ALTER TABLE dbo.Usuarios ADD id_empleado INT NULL;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Usuarios_Empleados')
BEGIN
    ALTER TABLE dbo.Usuarios
    ADD CONSTRAINT FK_Usuarios_Empleados
        FOREIGN KEY (id_empleado) REFERENCES dbo.Empleados (id_empleado);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Usuarios_Empleado' AND object_id = OBJECT_ID(N'dbo.Usuarios'))
    CREATE NONCLUSTERED INDEX IX_Usuarios_Empleado ON dbo.Usuarios (id_empleado);
GO

/* ---------------------------------------------------------------------------
   3. Regla de negocio en base de datos (defensa en profundidad):
      - Un empleado no perteneciente a IT no puede tener rol ADMIN_IT/TECNICO_IT.
      - No se puede vincular una cuenta a un empleado inactivo.
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.TR_Usuarios_ValidarEmpleadoIT', N'TR') IS NOT NULL
    DROP TRIGGER dbo.TR_Usuarios_ValidarEmpleadoIT;
GO

CREATE TRIGGER dbo.TR_Usuarios_ValidarEmpleadoIT
ON dbo.Usuarios
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF UPDATE(id_empleado) OR UPDATE(id_rol)
    BEGIN
        IF EXISTS (
            SELECT 1
              FROM inserted i
              INNER JOIN dbo.Empleados e ON e.id_empleado = i.id_empleado
             WHERE e.activo = 0
        )
        BEGIN
            THROW 50016, N'No se puede vincular un usuario a un empleado inactivo.', 1;
        END

        IF EXISTS (
            SELECT 1
              FROM inserted i
              INNER JOIN dbo.Empleados e ON e.id_empleado = i.id_empleado
              INNER JOIN dbo.Roles r ON r.id_rol = i.id_rol
             WHERE e.es_personal_it = 0
               AND r.nombre_rol IN (N'ADMIN_IT', N'TECNICO_IT')
        )
        BEGIN
            THROW 50017, N'Solo el personal de IT puede tener un rol de IT y recibir tickets.', 1;
        END
    END
END
GO

/* ---------------------------------------------------------------------------
   3b. Refuerzo del trigger de asignacion de tecnicos.
   El catalogo y el endpoint ya filtran es_personal_it = 1; la base de datos
   lo vuelve a validar para evitar asignaciones por fuera de la API.
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.TR_Tickets_ValidarTecnico', N'TR') IS NOT NULL
    DROP TRIGGER dbo.TR_Tickets_ValidarTecnico;
GO

CREATE TRIGGER dbo.TR_Tickets_ValidarTecnico
ON dbo.Tickets
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
          FROM inserted i
          INNER JOIN dbo.Usuarios u ON u.id_usuario = i.id_tecnico_asignado
          INNER JOIN dbo.Roles r ON r.id_rol = u.id_rol
          LEFT JOIN dbo.Empleados e ON e.id_empleado = u.id_empleado
         WHERE i.id_tecnico_asignado IS NOT NULL
           AND (
                r.nombre_rol <> N'TECNICO_IT'
                OR ISNULL(e.es_personal_it, 0) <> 1
                OR ISNULL(e.activo, 0) <> 1
           )
    )
    BEGIN
        THROW 50015, N'El tecnico asignado debe pertenecer al equipo de IT y tener rol TECNICO_IT.', 1;
    END
END
GO

/* ---------------------------------------------------------------------------
   4. Trazabilidad en Tickets.
   Se guarda una instantanea del solicitante: empleado de origen y su
   centro de costo al momento de crear el ticket. Las columnas son nullable
   para no romper el historial de cuentas creadas antes de este maestro.
   --------------------------------------------------------------------------- */
IF COL_LENGTH(N'dbo.Tickets', N'id_empleado') IS NULL
    ALTER TABLE dbo.Tickets ADD id_empleado INT NULL;
GO

IF COL_LENGTH(N'dbo.Tickets', N'area_centro_costo') IS NULL
    ALTER TABLE dbo.Tickets ADD area_centro_costo NVARCHAR(100) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Tickets_Empleados')
BEGIN
    ALTER TABLE dbo.Tickets
    ADD CONSTRAINT FK_Tickets_Empleados
        FOREIGN KEY (id_empleado) REFERENCES dbo.Empleados (id_empleado);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Tickets_Empleado' AND object_id = OBJECT_ID(N'dbo.Tickets'))
    CREATE NONCLUSTERED INDEX IX_Tickets_Empleado ON dbo.Tickets (id_empleado);
GO

UPDATE t
   SET t.id_empleado = u.id_empleado,
       t.area_centro_costo = e.area_centro_costo
  FROM dbo.Tickets t
  INNER JOIN dbo.Usuarios u ON u.id_usuario = t.id_solicitante
  INNER JOIN dbo.Empleados e ON e.id_empleado = u.id_empleado
 WHERE t.id_empleado IS NULL;
GO

IF OBJECT_ID(N'dbo.TR_Tickets_TrazabilidadEmpleado', N'TR') IS NOT NULL
    DROP TRIGGER dbo.TR_Tickets_TrazabilidadEmpleado;
GO

CREATE TRIGGER dbo.TR_Tickets_TrazabilidadEmpleado
ON dbo.Tickets
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF UPDATE(id_solicitante)
    BEGIN
        UPDATE t
           SET t.id_empleado = u.id_empleado,
               t.area_centro_costo = e.area_centro_costo
          FROM dbo.Tickets t
          INNER JOIN inserted i ON i.id_ticket = t.id_ticket
          INNER JOIN dbo.Usuarios u ON u.id_usuario = t.id_solicitante
          INNER JOIN dbo.Empleados e ON e.id_empleado = u.id_empleado;
    END
END
GO

/* ---------------------------------------------------------------------------
   5. Trazabilidad en la asignacion de equipos.
   Un equipo queda vinculado al empleado responsable y al centro de costo
   vigente. El historico se completa desde el ticket mas reciente de cada
   equipo.
   --------------------------------------------------------------------------- */
IF COL_LENGTH(N'dbo.Equipos', N'id_empleado_responsable') IS NULL
    ALTER TABLE dbo.Equipos ADD id_empleado_responsable INT NULL;
GO

IF COL_LENGTH(N'dbo.Equipos', N'area_centro_costo_responsable') IS NULL
    ALTER TABLE dbo.Equipos ADD area_centro_costo_responsable NVARCHAR(100) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Equipos_Empleados_Responsable')
BEGIN
    ALTER TABLE dbo.Equipos
    ADD CONSTRAINT FK_Equipos_Empleados_Responsable
        FOREIGN KEY (id_empleado_responsable) REFERENCES dbo.Empleados (id_empleado);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Equipos_EmpleadoResponsable' AND object_id = OBJECT_ID(N'dbo.Equipos'))
    CREATE NONCLUSTERED INDEX IX_Equipos_EmpleadoResponsable ON dbo.Equipos (id_empleado_responsable);
GO

UPDATE eq
   SET eq.id_empleado_responsable = x.id_empleado,
       eq.area_centro_costo_responsable = x.area_centro_costo
  FROM dbo.Equipos eq
  CROSS APPLY (
      SELECT TOP (1) t.id_empleado, t.area_centro_costo
        FROM dbo.Tickets t
       WHERE t.id_equipo = eq.id_equipo
         AND t.id_empleado IS NOT NULL
       ORDER BY t.fecha_creacion DESC, t.id_ticket DESC
  ) x
 WHERE eq.id_empleado_responsable IS NULL;
GO

IF OBJECT_ID(N'dbo.TR_Equipos_TrazabilidadEmpleado', N'TR') IS NOT NULL
    DROP TRIGGER dbo.TR_Equipos_TrazabilidadEmpleado;
GO

CREATE TRIGGER dbo.TR_Equipos_TrazabilidadEmpleado
ON dbo.Equipos
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    IF UPDATE(id_empleado_responsable)
    BEGIN
        UPDATE eq
           SET eq.area_centro_costo_responsable = e.area_centro_costo
          FROM dbo.Equipos eq
          INNER JOIN inserted i ON i.id_equipo = eq.id_equipo
          INNER JOIN dbo.Empleados e ON e.id_empleado = eq.id_empleado_responsable;

        UPDATE eq
           SET eq.area_centro_costo_responsable = NULL
          FROM dbo.Equipos eq
          INNER JOIN inserted i ON i.id_equipo = eq.id_equipo
         WHERE eq.id_empleado_responsable IS NULL;
    END
END
GO

/* ---------------------------------------------------------------------------
   6. Vistas de trazabilidad.
   --------------------------------------------------------------------------- */
IF OBJECT_ID(N'dbo.vw_TrazabilidadEmpleados', N'V') IS NOT NULL
    DROP VIEW dbo.vw_TrazabilidadEmpleados;
GO

CREATE VIEW dbo.vw_TrazabilidadEmpleados AS
SELECT e.id_empleado,
       e.nombre,
       e.puesto,
       e.area_centro_costo,
       e.es_personal_it,
       e.activo AS empleado_activo,
       u.id_usuario,
       u.usuario,
       u.activo AS usuario_activo,
       r.nombre_rol AS rol,
       d.nombre_departamento AS departamento,
       (SELECT COUNT(*) FROM dbo.Tickets t WHERE t.id_tecnico_asignado = u.id_usuario) AS tickets_asignados
  FROM dbo.Empleados e
  LEFT JOIN dbo.Usuarios u ON u.id_empleado = e.id_empleado
  LEFT JOIN dbo.Roles r ON r.id_rol = u.id_rol
  LEFT JOIN dbo.Departamentos d ON d.id_departamento = u.id_departamento;
GO

IF OBJECT_ID(N'dbo.vw_TicketsDetalle', N'V') IS NOT NULL
    DROP VIEW dbo.vw_TicketsDetalle;
GO

CREATE VIEW dbo.vw_TicketsDetalle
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
LEFT  JOIN dbo.EncuestasFinalizacion enc ON enc.id_ticket = t.id_ticket;
GO

/* ---------------------------------------------------------------------------
   7. Empleados de ejemplo. No se vinculan a cuentas automaticamente para no
      alterar usuarios existentes; sirven para probar el alta de usuarios.
   --------------------------------------------------------------------------- */
IF NOT EXISTS (SELECT 1 FROM dbo.Empleados)
BEGIN
    INSERT INTO dbo.Empleados (nombre, puesto, area_centro_costo, es_personal_it)
    VALUES
        (N'Laura Hernandez', N'Coordinadora de Produccion', N'Produccion', 0),
        (N'Mario Lopez',     N'Operador de Empaque',       N'Produccion', 0),
        (N'Ana Torres',      N'Analista de Calidad',       N'Control de Calidad', 0),
        (N'Carlos Ruiz',     N'Supervisor de Envios',      N'Envios', 0),
        (N'Patricia Vega',   N'Encargada de Recepcion',    N'Recepcion', 0),
        (N'Sofia Ramirez',   N'Administradora de IT',      N'Administracion', 1),
        (N'Diego Morales',   N'Tecnico de Soporte',        N'Administracion', 1);
END
GO

SELECT id_empleado, nombre, puesto, area_centro_costo, es_personal_it
  FROM dbo.Empleados
 ORDER BY nombre;
GO
