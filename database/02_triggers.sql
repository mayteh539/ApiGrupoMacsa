/* ============================================================================
   DB_MACSA_TICKETS - Triggers de integridad y auditoria
   ============================================================================ */

USE DB_MACSA_TICKETS;
GO

SET NOCOUNT ON;
GO

/* ---------------------------------------------------------------------------
   Genera el folio TCK-YYYY-#### de forma consecutiva y segura ante concurrencia.
   La API inserta el ticket sin codigo y lo lee de vuelta en la misma transaccion.
   --------------------------------------------------------------------------- */
CREATE OR ALTER TRIGGER dbo.TR_Tickets_GenerarCodigo
ON dbo.Tickets
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM inserted WHERE codigo_ticket IS NULL)
        RETURN;

    DECLARE @anio INT = YEAR(SYSDATETIME());
    DECLARE @pendientes INT = (SELECT COUNT(*) FROM inserted WHERE codigo_ticket IS NULL);

    IF NOT EXISTS (SELECT 1 FROM dbo.SecuenciasTicket WHERE anio = @anio)
    BEGIN
        INSERT INTO dbo.SecuenciasTicket (anio, ultimo_consecutivo) VALUES (@anio, 0);
    END

    UPDATE dbo.SecuenciasTicket WITH (UPDLOCK, HOLDLOCK)
       SET ultimo_consecutivo = ultimo_consecutivo + @pendientes
     WHERE anio = @anio;

    ;WITH base AS (
        SELECT i.id_ticket,
               ROW_NUMBER() OVER (ORDER BY i.id_ticket) AS rn
          FROM inserted i
         WHERE i.codigo_ticket IS NULL
    ), num AS (
        SELECT b.id_ticket,
               s.ultimo_consecutivo - @pendientes + b.rn AS consecutivo
          FROM base b
          CROSS JOIN dbo.SecuenciasTicket s
         WHERE s.anio = @anio
    )
    UPDATE t
       SET codigo_ticket = CONCAT(N'TCK-', @anio, N'-', RIGHT(N'0000' + CAST(n.consecutivo AS NVARCHAR(4)), 4))
      FROM dbo.Tickets t
      INNER JOIN num n ON n.id_ticket = t.id_ticket;
END
GO

/* ---------------------------------------------------------------------------
   Valida la maquina de estados y la coherencia del tecnico asignado.
   --------------------------------------------------------------------------- */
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
                (d.estado = N'RESUELTO'   AND i.estado IN (N'CERRADO'))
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

/* ---------------------------------------------------------------------------
   Solo se permite asignar usuarios con rol TECNICO_IT.
   --------------------------------------------------------------------------- */
CREATE OR ALTER TRIGGER dbo.TR_Tickets_ValidarTecnico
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
         WHERE i.id_tecnico_asignado IS NOT NULL
           AND r.nombre_rol <> N'TECNICO_IT'
    )
    BEGIN
        THROW 50015, N'El usuario asignado debe tener el rol TECNICO_IT.', 1;
    END
END
GO

/* ---------------------------------------------------------------------------
   Los tickets no se eliminan fisicamente: se cancelan.
   --------------------------------------------------------------------------- */
CREATE OR ALTER TRIGGER dbo.TR_Tickets_NoEliminar
ON dbo.Tickets
INSTEAD OF DELETE
AS
BEGIN
    SET NOCOUNT ON;
    THROW 50012, N'Los tickets no se eliminan; utilice el estado CANCELADO.', 1;
END
GO

/* ---------------------------------------------------------------------------
   El kardex es inmutable: prohibido UPDATE y DELETE.
   --------------------------------------------------------------------------- */
CREATE OR ALTER TRIGGER dbo.TR_HistorialTickets_Inmutable
ON dbo.HistorialTickets
INSTEAD OF UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    THROW 50013, N'El historial de tickets es inmutable.', 1;
END
GO

/* ---------------------------------------------------------------------------
   La encuesta solo la registra el solicitante sobre un ticket RESUELTO.
   --------------------------------------------------------------------------- */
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
         WHERE t.estado <> N'RESUELTO'
            OR t.id_solicitante <> e.id_usuario_evaluador
    )
    BEGIN
        THROW 50014, N'La encuesta solo la registra el solicitante sobre un ticket RESUELTO.', 1;
    END
END
GO
